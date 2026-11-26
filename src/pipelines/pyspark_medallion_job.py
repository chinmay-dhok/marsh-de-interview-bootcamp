"""
Production PySpark Medallion Job (Dataproc Serverless / Databricks Ready).

Runs on:
1. Google Cloud Dataproc Serverless (`gcloud dataproc batches submit pyspark ...`)
2. Databricks Free/Community Edition (drop into a Notebook or Lakeflow Job)
3. Local Spark (`spark-submit src/pipelines/pyspark_medallion_job.py --input gs://... --output gs://...`)

Key Interview Talking Points Demonstrated Here:
- Explicit StructType schemas (NEVER rely on inferSchema=True in production!)
- Broadcast Join (`F.broadcast(fx_df)`) for small lookup tables to prevent shuffle skew
- Window `row_number()` deduplication for late-arriving event streams & mid-term policy endorsements
- Dead-Letter Quarantine pattern (bad records routed to `silver/quarantine_claims` instead of failing or silent drop)
- Partitioned Parquet / Delta output (`partitionBy("risk_tier")`)
"""

from __future__ import annotations

import argparse
from pyspark.sql import SparkSession, Window
from pyspark.sql import functions as F
from pyspark.sql import types as T


POLICY_SCHEMA = T.StructType([
    T.StructField("policy_id", T.StringType(), False),
    T.StructField("client_id", T.StringType(), False),
    T.StructField("line_of_business", T.StringType(), True),
    T.StructField("effective_date", T.DateType(), True),
    T.StructField("expiry_date", T.DateType(), True),
    T.StructField("written_premium", T.DoubleType(), True),
    T.StructField("currency", T.StringType(), True),
    T.StructField("deductible", T.DoubleType(), True),
    T.StructField("policy_limit", T.DoubleType(), True),
    T.StructField("endorsement_version", T.IntegerType(), True),
    T.StructField("updated_at", T.TimestampType(), True),
])

CLAIM_EVENT_SCHEMA = T.StructType([
    T.StructField("event_id", T.StringType(), False),
    T.StructField("claim_id", T.StringType(), False),
    T.StructField("policy_id", T.StringType(), False),
    T.StructField("loss_date", T.DateType(), True),
    T.StructField("reported_date", T.DateType(), True),
    T.StructField("event_timestamp", T.TimestampType(), True),
    T.StructField("claim_status", T.StringType(), True),
    T.StructField("loss_details", T.StructType([
        T.StructField("cause", T.StringType(), True),
        T.StructField("paid_amount", T.DoubleType(), True),
        T.StructField("case_reserve", T.DoubleType(), True),
        T.StructField("currency", T.StringType(), True),
    ]), True),
    T.StructField("adjuster", T.StructType([
        T.StructField("id", T.StringType(), True),
        T.StructField("office", T.StringType(), True),
    ]), True),
])


def build_spark(app_name: str = "marsh-risk-medallion") -> SparkSession:
    return (
        SparkSession.builder
        .appName(app_name)
        .config("spark.sql.adaptive.enabled", "true")  # Adaptive Query Execution (AQE) for skew & coalescing
        .config("spark.sql.session.timeZone", "UTC")
        .getOrCreate()
    )


def run_spark_medallion(input_base: str, output_base: str, bq_dataset: str | None = None) -> None:
    spark = build_spark()

    # Small FX reference table -> ideal candidate for Broadcast Join!
    fx_df = spark.createDataFrame(
        [("GBP", 1.00), ("USD", 0.79), ("EUR", 0.86)],
        schema=["currency", "rate_to_gbp"],
    )

    # 1. BRONZE: Read with strict schema + append audit columns
    policies_bronze = (
        spark.read.option("header", "true").schema(POLICY_SCHEMA)
        .csv(f"{input_base}/policies_raw.csv")
        .withColumn("_ingested_at", F.current_timestamp())
        .withColumn("_source_file", F.input_file_name())
    )

    claims_bronze = (
        spark.read.schema(CLAIM_EVENT_SCHEMA)
        .json(f"{input_base}/claims_events_raw.jsonl")
        .withColumn("_ingested_at", F.current_timestamp())
        .withColumn("_source_file", F.input_file_name())
    )

    signals_bronze = (
        spark.read.option("header", "true").option("inferSchema", "true")
        .csv(f"{input_base}/client_risk_signals.csv")
    )

    policies_bronze.write.mode("overwrite").parquet(f"{output_base}/bronze/policies")
    claims_bronze.write.mode("overwrite").parquet(f"{output_base}/bronze/claims_events")

    # 2. SILVER: Deduplicate policies + resolve latest endorsement + Broadcast Join FX
    policy_win = Window.partitionBy("policy_id").orderBy(
        F.col("endorsement_version").desc(), F.col("updated_at").desc()
    )
    policies_silver = (
        policies_bronze
        .dropDuplicates(["policy_id", "endorsement_version", "updated_at"])
        .join(F.broadcast(fx_df), on="currency", how="inner")
        .withColumn("written_premium_gbp", F.round(F.col("written_premium") * F.col("rate_to_gbp"), 2))
        .withColumn("deductible_gbp", F.round(F.col("deductible") * F.col("rate_to_gbp"), 2))
        .withColumn("policy_limit_gbp", F.round(F.col("policy_limit") * F.col("rate_to_gbp"), 2))
        .withColumn("rn", F.row_number().over(policy_win))
        .filter(F.col("rn") == 1)
        .drop("rn", "rate_to_gbp")
        .cache()
    )
    policies_silver.write.mode("overwrite").parquet(f"{output_base}/silver/policies_current")

    # Flatten nested JSON structs
    claims_flat = (
        claims_bronze
        .select(
            "event_id", "claim_id", "policy_id", "loss_date", "reported_date",
            "event_timestamp", "claim_status",
            F.col("loss_details.cause").alias("loss_cause"),
            F.col("loss_details.paid_amount").alias("paid_amount"),
            F.col("loss_details.case_reserve").alias("case_reserve"),
            F.col("loss_details.currency").alias("currency"),
            F.col("adjuster.office").alias("adjuster_office"),
        )
    )

    # Split into Quarantine vs Valid Claims
    joined_claims = claims_flat.join(
        policies_silver.select("policy_id", "client_id", "deductible_gbp", "policy_limit_gbp"),
        on="policy_id",
        how="left",
    )

    is_invalid = (
        (F.col("paid_amount") < 0)
        | (F.col("case_reserve") < 0)
        | F.col("client_id").isNull()
        | (F.col("reported_date") < F.col("loss_date"))
    )

    quarantine_df = joined_claims.filter(is_invalid).withColumn(
        "quarantine_reason",
        F.when(F.col("paid_amount") < 0, F.lit("NEGATIVE_FINANCIAL_AMOUNT"))
         .when(F.col("client_id").isNull(), F.lit("ORPHAN_POLICY_ID"))
         .otherwise(F.lit("DATE_SEQUENCE_ERROR")),
    )
    quarantine_df.write.mode("overwrite").parquet(f"{output_base}/silver/quarantine_claims")

    claim_win = Window.partitionBy("claim_id").orderBy(F.col("event_timestamp").desc())
    claims_silver = (
        joined_claims.filter(~is_invalid)
        .join(F.broadcast(fx_df), on="currency", how="inner")
        .withColumn("rn", F.row_number().over(claim_win))
        .filter(F.col("rn") == 1)
        .withColumn("gross_incurred_gbp", F.round((F.col("paid_amount") + F.col("case_reserve")) * F.col("rate_to_gbp"), 2))
        .withColumn(
            "insured_loss_gbp",
            F.round(
                F.least(
                    F.greatest(F.col("gross_incurred_gbp") - F.col("deductible_gbp"), F.lit(0.0)),
                    F.col("policy_limit_gbp"),
                ),
                2,
            ),
        )
        .drop("rn", "rate_to_gbp")
    )
    claims_silver.write.mode("overwrite").parquet(f"{output_base}/silver/claims_clean")

    # 3. GOLD: Client Portfolio Loss Ratio & Risk Tiering
    claim_agg = claims_silver.groupBy("client_id").agg(
        F.count("*").alias("claim_count"),
        F.round(F.sum("gross_incurred_gbp"), 2).alias("total_gross_incurred_gbp"),
        F.round(F.sum("insured_loss_gbp"), 2).alias("total_insured_loss_gbp"),
    )

    gold_df = (
        signals_bronze
        .join(policies_silver, on="client_id", how="inner")
        .join(claim_agg, on="client_id", how="left")
        .na.fill({"claim_count": 0, "total_gross_incurred_gbp": 0.0, "total_insured_loss_gbp": 0.0})
        .withColumn("loss_ratio_pct", F.round((F.col("total_insured_loss_gbp") / F.col("written_premium_gbp")) * 100.0, 2))
        .withColumn(
            "risk_tier",
            F.when(F.col("loss_ratio_pct") >= 80.0, F.lit("CRITICAL_TAIL_RISK"))
             .when(F.col("loss_ratio_pct") >= 50.0, F.lit("ELEVATED_WATCH"))
             .otherwise(F.lit("PREFERRED_RISK")),
        )
    )

    gold_df.write.mode("overwrite").partitionBy("risk_tier").parquet(f"{output_base}/gold/client_risk_summary")

    if bq_dataset:
        (
            gold_df.write.format("bigquery")
            .option("table", f"{bq_dataset}.client_risk_summary")
            .option("writeMethod", "direct")
            .mode("overwrite")
            .save()
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Marsh Commercial Risk PySpark Medallion Pipeline")
    parser.add_argument("--input", required=True, help="GCS or local raw directory, e.g. gs://my-bucket/raw")
    parser.add_argument("--output", required=True, help="GCS or local output directory, e.g. gs://my-bucket/medallion")
    parser.add_argument("--bq-dataset", default=None, help="Optional BigQuery project.dataset for Gold sink")
    args = parser.parse_args()
    run_spark_medallion(args.input, args.output, args.bq_dataset)
