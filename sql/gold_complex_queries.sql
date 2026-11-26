-- ============================================================================
-- MARSH RISK CONSULTING — 6 INTERVIEW-GRADE COMPLEX SQL QUERIES
-- Compatible with Google BigQuery & Databricks Spark SQL
-- ============================================================================

-- 1. DEDUPLICATING LATE-ARRIVING CLAIM WEBHOOKS WITH `QUALIFY`
-- Interview Why: Streaming/webhook pipelines deliver at-least-once events and
-- reserve updates. `QUALIFY` filters window functions cleanly without a subquery.
SELECT
  claim_id,
  event_id AS latest_event_id,
  policy_id,
  loss_date,
  reported_date,
  paid_amount + case_reserve AS gross_incurred_orig,
  currency,
  event_timestamp
FROM `marsh_bronze.claims_events_raw`
WHERE paid_amount >= 0 AND case_reserve >= 0
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY claim_id
  ORDER BY event_timestamp DESC
) = 1;


-- 2. SCD TYPE 2 POLICY TIMELINE USING `LEAD()` WINDOW FUNCTION
-- Interview Why: Commercial policies get mid-term endorsements (e.g., adding 50 trucks
-- in June). Analysts overwrite rows; Data Engineers preserve point-in-time history!
WITH dedup_policies AS (
  SELECT DISTINCT * FROM `marsh_bronze.policies_raw`
)
SELECT
  policy_id,
  client_id,
  endorsement_version,
  written_premium,
  policy_limit,
  updated_at AS valid_from,
  LEAD(updated_at) OVER (
    PARTITION BY policy_id
    ORDER BY endorsement_version ASC
  ) AS valid_to,
  LEAD(updated_at) OVER (
    PARTITION BY policy_id
    ORDER BY endorsement_version ASC
  ) IS NULL AS is_current
FROM dedup_policies;


-- 3. POINT-IN-TIME AS-OF JOIN (WHICH ENDORSEMENT COVERED THE CLAIM ON LOSS DATE?)
-- Interview Why: Classic Senior DE question! If a claim happened in February,
-- it must be evaluated against Endorsement v1's limit (£5M), NOT June's v2 (£6M).
SELECT
  c.claim_id,
  c.loss_date,
  p.policy_id,
  p.endorsement_version AS governing_endorsement,
  p.deductible_gbp,
  p.policy_limit_gbp
FROM `marsh_silver.claims_clean` c
JOIN `marsh_silver.policies_scd2` p
  ON c.policy_id = p.policy_id
 AND TIMESTAMP(c.loss_date) >= p.valid_from
 AND (TIMESTAMP(c.loss_date) < p.valid_to OR p.valid_to IS NULL);


-- 4. ROLLING 3-YEAR LOSS RATIO & YOY DETERIORATION (`ROWS BETWEEN` + `LAG`)
-- Interview Why: Underwriters price renewals using multi-year rolling performance,
-- not single-year noise.
WITH annual_client_perf AS (
  SELECT
    client_id,
    EXTRACT(YEAR FROM loss_date) AS uw_year,
    SUM(insured_loss_gbp) AS annual_insured_loss,
    MAX(earned_premium_gbp) AS annual_earned_premium,
    SAFE_DIVIDE(SUM(insured_loss_gbp), MAX(earned_premium_gbp)) AS annual_loss_ratio
  FROM `marsh_gold.policy_claims_mart`
  GROUP BY client_id, uw_year
)
SELECT
  client_id,
  uw_year,
  ROUND(annual_loss_ratio * 100, 2) AS loss_ratio_pct,
  ROUND(AVG(annual_loss_ratio) OVER (
    PARTITION BY client_id
    ORDER BY uw_year
    ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
  ) * 100, 2) AS rolling_3yr_loss_ratio_pct,
  ROUND((annual_loss_ratio - LAG(annual_loss_ratio) OVER (
    PARTITION BY client_id ORDER BY uw_year
  )) * 100, 2) AS yoy_loss_ratio_delta_pts
FROM annual_client_perf;


-- 5. TAIL-RISK PERCENTILE & Z-SCORE ANOMALY DETECTION BY INDUSTRY SECTOR
-- Interview Why: Combines SQL window analytics with inferential statistics (JD ask!).
SELECT
  client_id,
  client_name,
  industry_sector,
  total_insured_loss_gbp,
  ROUND(PERCENT_RANK() OVER (
    PARTITION BY industry_sector
    ORDER BY total_insured_loss_gbp
  ) * 100, 1) AS sector_loss_percentile,
  ROUND(
    SAFE_DIVIDE(
      total_insured_loss_gbp - AVG(total_insured_loss_gbp) OVER (PARTITION BY industry_sector),
      NULLIF(STDDEV_POP(total_insured_loss_gbp) OVER (PARTITION BY industry_sector), 0)
    ),
    2
  ) AS sector_loss_zscore
FROM `marsh_gold.client_risk_summary`;


-- 6. ACTUARIAL LOSS DEVELOPMENT COHORT TRIANGLE (REPORTING LAG BUCKETS)
-- Interview Why: Used to estimate IBNR (Incurred But Not Reported) reserves!
SELECT
  DATE_TRUNC(loss_date, QUARTER) AS accident_quarter,
  SUM(CASE WHEN reporting_lag_days <= 7 THEN gross_incurred_gbp ELSE 0 END) AS dev_0_7_days_gbp,
  SUM(CASE WHEN reporting_lag_days <= 30 THEN gross_incurred_gbp ELSE 0 END) AS dev_0_30_days_gbp,
  SUM(CASE WHEN reporting_lag_days <= 90 THEN gross_incurred_gbp ELSE 0 END) AS dev_0_90_days_gbp,
  SUM(gross_incurred_gbp) AS ultimate_reported_to_date_gbp
FROM `marsh_silver.claims_clean`
GROUP BY accident_quarter
ORDER BY accident_quarter;
