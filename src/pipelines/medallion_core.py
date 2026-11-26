"""
Medallion Architecture Pipeline (Bronze -> Silver -> Gold) using DuckDB + Python.

Why both `medallion_core.py` (DuckDB/SQL) AND `pyspark_medallion_job.py` (PySpark)?
- `medallion_core.py` runs in <1 second on ANY laptop with zero Java setup so you can iterate,
  run all 12 pytest tests, and power the FastAPI Risk Service locally & on Cloud Run.
- `pyspark_medallion_job.py` implements the EXACT same Bronze->Silver->Gold pipeline in native
  PySpark for GCP Dataproc Serverless and Databricks interviews!
"""

from __future__ import annotations

import csv
import hashlib
import json
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import duckdb

from data.generator.generate_marsh_data import RAW_DIR, generate_all
from src.models.risk_scorer import (
    FX_RATES_TO_GBP,
    compute_insured_loss,
    evaluate_client_risk,
)

BASE_DIR = Path(__file__).resolve().parents[2]
WAREHOUSE_PATH = BASE_DIR / "data" / "warehouse" / "marsh_medallion.duckdb"


def run_medallion_pipeline(
    raw_dir: Path = RAW_DIR,
    db_path: Path = WAREHOUSE_PATH,
    valuation_date: date = date(2026, 11, 26),
) -> duckdb.DuckDBPyConnection:
    """Executes end-to-end Bronze -> Silver -> Gold pipeline and returns an open DuckDB connection."""
    if not (raw_dir / "policies_raw.csv").exists():
        generate_all(output_dir=raw_dir)

    db_path.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(db_path))
    ingested_at = datetime.now(timezone.utc).isoformat()

    # =========================================================================
    # LAYER 1: BRONZE (Raw Immutable Landing + Audit Metadata)
    # =========================================================================
    con.execute("CREATE SCHEMA IF NOT EXISTS bronze;")
    con.execute("CREATE SCHEMA IF NOT EXISTS silver;")
    con.execute("CREATE SCHEMA IF NOT EXISTS gold;")

    con.execute(
        f"""
        CREATE OR REPLACE TABLE bronze.policies_raw AS
        SELECT
            *,
            '{ingested_at}' AS _ingested_at,
            'policies_raw.csv' AS _source_file
        FROM read_csv_auto('{raw_dir / "policies_raw.csv"}');
        """
    )

    con.execute(
        f"""
        CREATE OR REPLACE TABLE bronze.client_risk_signals_raw AS
        SELECT
            *,
            '{ingested_at}' AS _ingested_at,
            'client_risk_signals.csv' AS _source_file
        FROM read_csv_auto('{raw_dir / "client_risk_signals.csv"}');
        """
    )

    # Flatten top-level JSONL into Bronze while preserving raw payload string for replayability
    bronze_claims_rows: list[tuple[Any, ...]] = []
    with (raw_dir / "claims_events_raw.jsonl").open("r", encoding="utf-8") as f:
        for line in f:
            raw_str = line.strip()
            if not raw_str:
                continue
            payload = json.loads(raw_str)
            row_hash = hashlib.sha256(raw_str.encode("utf-8")).hexdigest()[:16]
            loss = payload.get("loss_details", {})
            adj = payload.get("adjuster", {})
            bronze_claims_rows.append((
                payload["event_id"],
                payload["claim_id"],
                payload["policy_id"],
                payload["loss_date"],
                payload["reported_date"],
                payload["event_timestamp"],
                payload["claim_status"],
                loss.get("cause"),
                float(loss.get("paid_amount", 0.0)),
                float(loss.get("case_reserve", 0.0)),
                loss.get("currency", "GBP"),
                adj.get("id"),
                adj.get("office"),
                raw_str,
                row_hash,
                ingested_at,
            ))

    con.execute("""
        CREATE OR REPLACE TABLE bronze.claims_events_raw (
            event_id VARCHAR,
            claim_id VARCHAR,
            policy_id VARCHAR,
            loss_date DATE,
            reported_date DATE,
            event_timestamp TIMESTAMPTZ,
            claim_status VARCHAR,
            loss_cause VARCHAR,
            paid_amount DOUBLE,
            case_reserve DOUBLE,
            currency VARCHAR,
            adjuster_id VARCHAR,
            adjuster_office VARCHAR,
            _raw_json VARCHAR,
            _row_hash VARCHAR,
            _ingested_at VARCHAR
        );
    """)
    con.executemany(
        "INSERT INTO bronze.claims_events_raw VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        bronze_claims_rows,
    )

    # =========================================================================
    # LAYER 2: SILVER (Cleaned, Deduplicated, FX-Normalized, Quarantined)
    # =========================================================================
    con.execute("""
        CREATE OR REPLACE TABLE silver.fx_rates (currency VARCHAR PRIMARY KEY, rate_to_gbp DOUBLE);
    """)
    con.executemany("INSERT INTO silver.fx_rates VALUES (?, ?)", list(FX_RATES_TO_GBP.items()))

    # 2A. Deduplicate exact duplicate broker uploads AND resolve latest endorsement + SCD2 history
    con.execute("""
        CREATE OR REPLACE TABLE silver.policies_scd2 AS
        WITH exact_dedup AS (
            SELECT DISTINCT
                policy_id,
                client_id,
                line_of_business,
                CAST(effective_date AS DATE) AS effective_date,
                CAST(expiry_date AS DATE) AS expiry_date,
                CAST(written_premium AS DOUBLE) AS written_premium_orig,
                currency,
                CAST(deductible AS DOUBLE) AS deductible_orig,
                CAST(policy_limit AS DOUBLE) AS policy_limit_orig,
                CAST(endorsement_version AS INTEGER) AS endorsement_version,
                CAST(updated_at AS TIMESTAMPTZ) AS updated_at
            FROM bronze.policies_raw
        )
        SELECT
            p.policy_id,
            p.client_id,
            p.line_of_business,
            p.effective_date,
            p.expiry_date,
            p.currency AS original_currency,
            ROUND(p.written_premium_orig * fx.rate_to_gbp, 2) AS written_premium_gbp,
            ROUND(p.deductible_orig * fx.rate_to_gbp, 2) AS deductible_gbp,
            ROUND(p.policy_limit_orig * fx.rate_to_gbp, 2) AS policy_limit_gbp,
            p.endorsement_version,
            p.updated_at AS valid_from,
            LEAD(p.updated_at) OVER (PARTITION BY p.policy_id ORDER BY p.endorsement_version) AS valid_to,
            CASE
                WHEN ROW_NUMBER() OVER (PARTITION BY p.policy_id ORDER BY p.endorsement_version DESC, p.updated_at DESC) = 1
                THEN TRUE ELSE FALSE
            END AS is_current
        FROM exact_dedup p
        JOIN silver.fx_rates fx ON p.currency = fx.currency;
    """)

    con.execute("""
        CREATE OR REPLACE TABLE silver.policies_current AS
        SELECT * FROM silver.policies_scd2 WHERE is_current = TRUE;
    """)

    # 2B. Quarantine invalid / corrupt / orphan claims (Dead-Letter Pattern!)
    con.execute("""
        CREATE OR REPLACE TABLE silver.quarantine_claims AS
        SELECT
            c.*,
            CASE
                WHEN c.paid_amount < 0 OR c.case_reserve < 0 THEN 'NEGATIVE_FINANCIAL_AMOUNT'
                WHEN p.policy_id IS NULL THEN 'ORPHAN_POLICY_ID'
                WHEN c.reported_date < c.loss_date THEN 'REPORTED_BEFORE_LOSS_DATE'
                ELSE 'UNKNOWN_RULE_VIOLATION'
            END AS quarantine_reason
        FROM bronze.claims_events_raw c
        LEFT JOIN silver.policies_current p ON c.policy_id = p.policy_id
        WHERE c.paid_amount < 0
           OR c.case_reserve < 0
           OR p.policy_id IS NULL
           OR c.reported_date < c.loss_date;
    """)

    # 2C. Validated & Deduplicated Claims (Latest event_timestamp per claim_id wins + Policy Limit/Deductible applied)
    valid_claims = con.execute("""
        WITH valid_events AS (
            SELECT
                c.*,
                fx.rate_to_gbp,
                p.client_id,
                p.deductible_gbp,
                p.policy_limit_gbp,
                ROW_NUMBER() OVER (PARTITION BY c.claim_id ORDER BY c.event_timestamp DESC) AS rn
            FROM bronze.claims_events_raw c
            JOIN silver.policies_current p ON c.policy_id = p.policy_id
            JOIN silver.fx_rates fx ON c.currency = fx.currency
            WHERE c.paid_amount >= 0
              AND c.case_reserve >= 0
              AND c.reported_date >= c.loss_date
        )
        SELECT
            claim_id,
            event_id AS latest_event_id,
            policy_id,
            client_id,
            loss_date,
            reported_date,
            DATE_DIFF('day', loss_date, reported_date) AS reporting_lag_days,
            event_timestamp AS latest_event_timestamp,
            claim_status,
            loss_cause,
            currency AS original_currency,
            ROUND(paid_amount * rate_to_gbp, 2) AS paid_gbp,
            ROUND(case_reserve * rate_to_gbp, 2) AS reserve_gbp,
            ROUND((paid_amount + case_reserve) * rate_to_gbp, 2) AS gross_incurred_gbp,
            deductible_gbp,
            policy_limit_gbp,
            adjuster_office
        FROM valid_events
        WHERE rn = 1;
    """).fetchall()

    con.execute("""
        CREATE OR REPLACE TABLE silver.claims_clean (
            claim_id VARCHAR PRIMARY KEY,
            latest_event_id VARCHAR,
            policy_id VARCHAR,
            client_id VARCHAR,
            loss_date DATE,
            reported_date DATE,
            reporting_lag_days INTEGER,
            latest_event_timestamp TIMESTAMPTZ,
            claim_status VARCHAR,
            loss_cause VARCHAR,
            original_currency VARCHAR,
            paid_gbp DOUBLE,
            reserve_gbp DOUBLE,
            gross_incurred_gbp DOUBLE,
            deductible_gbp DOUBLE,
            policy_limit_gbp DOUBLE,
            insured_loss_gbp DOUBLE,
            client_retained_gbp DOUBLE,
            excess_over_limit_gbp DOUBLE,
            adjuster_office VARCHAR
        );
    """)

    enriched_claims: list[tuple[Any, ...]] = []
    for row in valid_claims:
        (
            claim_id, latest_event_id, policy_id, client_id, loss_date, reported_date,
            lag_days, evt_ts, status, cause, orig_curr, paid_gbp, reserve_gbp,
            gross_gbp, ded_gbp, lim_gbp, office
        ) = row
        insured, retained, excess = compute_insured_loss(gross_gbp, ded_gbp, lim_gbp)
        enriched_claims.append((
            claim_id, latest_event_id, policy_id, client_id, loss_date, reported_date,
            lag_days, evt_ts, status, cause, orig_curr, paid_gbp, reserve_gbp,
            gross_gbp, ded_gbp, lim_gbp, insured, retained, excess, office
        ))

    con.executemany(
        "INSERT INTO silver.claims_clean VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        enriched_claims,
    )

    # =========================================================================
    # LAYER 3: GOLD (Actuarial Loss Ratios, Credibility Risk Scores, Executive Mart)
    # =========================================================================
    val_date_str = valuation_date.isoformat()
    portfolio_rows = con.execute(f"""
        WITH policy_earned AS (
            SELECT
                p.client_id,
                p.policy_id,
                p.line_of_business,
                p.written_premium_gbp,
                p.deductible_gbp,
                p.policy_limit_gbp,
                GREATEST(0.05, LEAST(1.0,
                    CAST(DATE_DIFF('day', p.effective_date, DATE '{val_date_str}') AS DOUBLE)
                    / NULLIF(CAST(DATE_DIFF('day', p.effective_date, p.expiry_date) AS DOUBLE), 0)
                )) AS earned_exposure_fraction,
                ROUND(p.written_premium_gbp * GREATEST(0.05, LEAST(1.0,
                    CAST(DATE_DIFF('day', p.effective_date, DATE '{val_date_str}') AS DOUBLE)
                    / NULLIF(CAST(DATE_DIFF('day', p.effective_date, p.expiry_date) AS DOUBLE), 0)
                )), 2) AS earned_premium_gbp
            FROM silver.policies_current p
        ),
        claim_agg AS (
            SELECT
                client_id,
                COUNT(*) AS active_year_claim_count,
                ROUND(SUM(gross_incurred_gbp), 2) AS total_gross_incurred_gbp,
                ROUND(SUM(insured_loss_gbp), 2) AS total_insured_loss_gbp,
                ROUND(SUM(client_retained_gbp), 2) AS total_client_retained_gbp,
                ROUND(AVG(reporting_lag_days), 1) AS avg_reporting_lag_days
            FROM silver.claims_clean
            GROUP BY client_id
        )
        SELECT
            s.client_id,
            s.client_name,
            s.industry_sector,
            s.region,
            CAST(s.annual_revenue_gbp AS DOUBLE) AS annual_revenue_gbp,
            pe.policy_id,
            pe.line_of_business,
            pe.written_premium_gbp,
            pe.earned_premium_gbp,
            pe.deductible_gbp,
            pe.policy_limit_gbp,
            COALESCE(ca.active_year_claim_count, 0) AS active_year_claim_count,
            COALESCE(ca.total_gross_incurred_gbp, 0.0) AS total_gross_incurred_gbp,
            COALESCE(ca.total_insured_loss_gbp, 0.0) AS total_insured_loss_gbp,
            COALESCE(ca.total_client_retained_gbp, 0.0) AS total_client_retained_gbp,
            COALESCE(ca.avg_reporting_lag_days, 0.0) AS avg_reporting_lag_days,
            CAST(s.prior_3yr_claim_count AS INTEGER) + COALESCE(ca.active_year_claim_count, 0) AS total_claim_count_window,
            CAST(s.flood_risk_index AS DOUBLE) AS flood_risk_index,
            CAST(s.fire_safety_score AS DOUBLE) AS fire_safety_score,
            CAST(s.cyber_hygiene_score AS DOUBLE) AS cyber_hygiene_score
        FROM bronze.client_risk_signals_raw s
        JOIN policy_earned pe ON s.client_id = pe.client_id
        LEFT JOIN claim_agg ca ON s.client_id = ca.client_id;
    """).fetchall()

    con.execute("""
        CREATE OR REPLACE TABLE gold.client_risk_summary (
            client_id VARCHAR PRIMARY KEY,
            client_name VARCHAR,
            industry_sector VARCHAR,
            region VARCHAR,
            annual_revenue_gbp DOUBLE,
            policy_id VARCHAR,
            line_of_business VARCHAR,
            written_premium_gbp DOUBLE,
            earned_premium_gbp DOUBLE,
            deductible_gbp DOUBLE,
            policy_limit_gbp DOUBLE,
            active_year_claim_count INTEGER,
            total_gross_incurred_gbp DOUBLE,
            total_insured_loss_gbp DOUBLE,
            total_client_retained_gbp DOUBLE,
            avg_reporting_lag_days DOUBLE,
            loss_ratio_pct DOUBLE,
            credibility_factor_z DOUBLE,
            credibility_weighted_loss_ratio_pct DOUBLE,
            composite_risk_score DOUBLE,
            risk_tier VARCHAR,
            recommended_premium_adjustment_pct DOUBLE,
            consulting_advisory VARCHAR
        );
    """)

    gold_rows: list[tuple[Any, ...]] = []
    for r in portfolio_rows:
        (
            cid, cname, sector, region, rev, pid, lob, wp, ep, ded, lim,
            clm_cnt, gross_inc, ins_loss, ret_loss, lag_days, total_3yr_cnt,
            flood_idx, fire_sc, cyber_sc
        ) = r
        assessment = evaluate_client_risk(
            client_id=cid,
            earned_premium_gbp=ep,
            insured_incurred_loss_gbp=ins_loss,
            claim_count_3yr=total_3yr_cnt,
            flood_risk_index=flood_idx,
            fire_safety_score=fire_sc,
            cyber_hygiene_score=cyber_sc,
        )
        gold_rows.append((
            cid, cname, sector, region, rev, pid, lob, wp, ep, ded, lim,
            clm_cnt, gross_inc, ins_loss, ret_loss, lag_days,
            assessment.loss_ratio_pct,
            assessment.credibility_factor_z,
            assessment.credibility_weighted_loss_ratio_pct,
            assessment.composite_risk_score,
            assessment.risk_tier,
            assessment.recommended_premium_adjustment_pct,
            assessment.consulting_advisory,
        ))

    con.executemany(
        "INSERT INTO gold.client_risk_summary VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        gold_rows,
    )

    return con


if __name__ == "__main__":
    conn = run_medallion_pipeline()
    summary = conn.execute(
        "SELECT client_id, client_name, loss_ratio_pct, composite_risk_score, risk_tier FROM gold.client_risk_summary ORDER BY composite_risk_score DESC"
    ).fetchall()
    print("\n=== GOLD CLIENT RISK SUMMARY ===")
    for row in summary:
        print(row)
    quarantined = conn.execute("SELECT claim_id, policy_id, paid_amount, quarantine_reason FROM silver.quarantine_claims").fetchall()
    print("\n=== SILVER QUARANTINED CLAIMS ===")
    for q in quarantined:
        print(q)
