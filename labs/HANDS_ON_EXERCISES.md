# 🛠️ 5 Hands-On Practical Missions (Don't Just Read — Break, Build & Test!)

Running pre-written code won't make you confident in a technical round—**changing the pipeline, watching tests fail, and fixing them yourself** is what builds real muscle memory by Sunday afternoon!

Complete these 5 bite-sized missions in order (each takes ~30–45 minutes):

---

## Mission 1: Break & Fix the Quarantine Gate (Silver Data Quality)
**Real-Life Scenario:** A broker sends a claim where `reported_date` (`2026-05-01`) is **earlier** than `loss_date` (`2026-05-10`)—impossible time-travel!
1. Open `data/generator/generate_marsh_data.py` and append a new event `EVT-9011` (`CLM-5010`, `POL-2026-001`) with `loss_date: "2026-05-10"` and `reported_date: "2026-05-01"`.
2. Re-run `python -m src.pipelines.medallion_core` and inspect `silver.quarantine_claims`.
3. Notice `TC-01` and `TC-10` fail because row counts changed from `10 -> 11` and `quarantined 2 -> 3`!
4. Add a dedicated test `test_tc13_reported_before_loss_date_quarantined` in `tests/test_pipeline_and_api.py` asserting `quarantine_reason == 'REPORTED_BEFORE_LOSS_DATE'`.

---

## Mission 2: Add Canadian Dollar (`CAD`) Expansion (Broadcast Join & Schema)
**Real-Life Scenario:** Marsh UK Analytics onboards a multinational client with a Canadian subsidiary (`CAD` currency, FX rate `0.57` to GBP).
1. Add `"CAD": 0.57` to `FX_RATES_TO_GBP` in `src/models/risk_scorer.py` AND `fx_df` in `src/pipelines/pyspark_medallion_job.py`.
2. Ask yourself (Interview Check!): *What happens in `silver.policies_scd2` if a `CAD` policy arrives BEFORE `silver.fx_rates` has `CAD`?*
   - Right now it uses `INNER JOIN`, which **silently drops** unknown currencies!
   - **Upgrade Challenge:** Change the FX join check so unknown currencies route to a quarantine table or raise a clear data quality alert.

---

## Mission 3: Point-in-Time SCD Type 2 Endorsement Join (Senior SQL Skill)
**Real-Life Scenario:** Look closely at `POL-2026-001`:
- Endorsement v1 (`2026-01-01` to `2026-06-01`): Policy Limit = **£5,000,000**
- Endorsement v2 (`2026-06-01` onwards): Policy Limit = **£6,000,000**
- Claim `CLM-5001` happened on **`2026-02-14`**!
1. Check `src/pipelines/medallion_core.py` line ~190: right now `valid_events` joins `silver.policies_current` (which uses v2's £6M limit for all claims!).
2. Modify the join in `medallion_core.py` to join `silver.policies_scd2` using the **Point-in-Time range condition** from Query #3 in `sql/gold_complex_queries.sql`:
   ```sql
   JOIN silver.policies_scd2 p
     ON c.policy_id = p.policy_id
    AND CAST(c.loss_date AS TIMESTAMPTZ) >= p.valid_from
    AND (CAST(c.loss_date AS TIMESTAMPTZ) < p.valid_to OR p.valid_to IS NULL)
   ```
3. Run `pytest -v` to confirm everything passes—and now you have a killer story about **fixing an SCD Type 2 point-in-time bug** to share with your Marsh interviewer!

---

## Mission 4: Build a New API Endpoint for Data Governance (`/api/v1/quarantine`)
**Real-Life Scenario:** Marsh Operations wants a live API endpoint showing all quarantined claims grouped by `quarantine_reason` so brokers can fix corrupt feeds.
1. Open `src/api/main.py` and create:
   ```python
   @app.get("/api/v1/quarantine")
   def get_quarantined_claims():
       ...
   ```
   returning each quarantined `claim_id`, `policy_id`, `paid_amount`, and `quarantine_reason`.
2. Start the server (`uvicorn src.api.main:app --reload`), open `http://127.0.0.1:8000/docs`, and test it interactively!
3. Write an API test using `api_client.get("/api/v1/quarantine")` in `tests/test_pipeline_and_api.py`.

---

## Mission 5: Ship to GitHub CI/CD + GCP Dataproc Serverless & Cloud Run
1. Push your commits to your personal GitHub repo and verify the **GitHub Actions** workflow (`Marsh Risk Medallion CI`) turns green ✅.
2. Run `./scripts/gcp_setup.sh <GCP_PROJECT_ID>` to execute the distributed PySpark job on **Dataproc Serverless**, populate **BigQuery Gold**, and deploy your **FastAPI Cloud Run** URL.
3. Capture 3 screenshots for your GitHub `README.md`:
   - Dataproc Serverless PySpark batch succeeded
   - BigQuery `gold.client_risk_summary` query output
   - Live Cloud Run `/docs` Swagger UI executing `/api/v1/simulate-deductible`
4. *(After your interview)* Run `./scripts/gcp_cleanup.sh <GCP_PROJECT_ID>` so ₹0 ongoing cloud charges remain!
