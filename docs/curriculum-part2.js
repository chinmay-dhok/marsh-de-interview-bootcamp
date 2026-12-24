window.MODULES_PART_2 = [
  {
    id: "m5-complex-sql",
    num: "06",
    group: "Engineering Core (PySpark & SQL)",
    title: "Complex SQL Mastery (6 Marsh Interview Queries)",
    duration: "35 min",
    summary: "Master QUALIFY deduplication, SCD Type 2 LEAD() windows, Point-in-Time As-Of Joins, Rolling 3-Year Loss Ratios, Z-Score outliers, and Cohort Triangles.",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">🧠 Why SQL Window Functions Separate Senior Candidates from Beginners</div>
        <p>A normal <code>GROUP BY</code> squashes 10 rows of a client into 1 summary row—losing the individual rows! A <strong>Window Function</strong> (<code>OVER (PARTITION BY ... ORDER BY ...)</code>) lets each row "peek" at its neighbors (previous year, next policy version, industry average) <strong>without collapsing the rows</strong>.</p>
      </div>

      <div class="section-block">
        <div class="section-title">📊 Click Each of the 6 Production SQL Queries to Study &amp; Copy</div>

        <div class="accordion open">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>1. Deduplicating Webhook Streams in One Step with <code>QUALIFY</code></span>
            <span class="badge badge-silver">BigQuery &amp; Databricks SQL</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Why interviewers love this:</strong> Instead of wrapping <code>ROW_NUMBER()</code> inside a messy CTE just to write <code>WHERE rn = 1</code>, modern cloud warehouses (BigQuery, Databricks, Snowflake, DuckDB) support <code>QUALIFY</code>—which is <code>HAVING</code> for window functions!</p>
            <div class="code-wrap">
              <div class="code-header"><span>Query 1 — Latest Claim Event Wins</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">SELECT
  claim_id,
  event_id AS latest_event_id,
  policy_id,
  paid_amount + case_reserve AS gross_incurred_orig,
  event_timestamp
FROM marsh_bronze.claims_events_raw
WHERE paid_amount >= 0 AND case_reserve >= 0
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY claim_id
  ORDER BY event_timestamp DESC
) = 1;</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>2. Building SCD Type 2 Policy History Using <code>LEAD()</code></span>
            <span class="badge badge-gold">Data Modeling</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>How it works:</strong> When Policy <code>POL-2026-001</code> gets Endorsement v2 on June 1, v1's <code>valid_to</code> becomes June 1 automatically by peeking one row ahead with <code>LEAD(updated_at)</code>! The newest row has <code>valid_to IS NULL</code> (meaning currently active).</p>
            <div class="code-wrap">
              <div class="code-header"><span>Query 2 — SCD Type 2 Dimension Builder</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">WITH dedup_policies AS (
  SELECT DISTINCT * FROM marsh_bronze.policies_raw
)
SELECT
  policy_id,
  client_id,
  endorsement_version,
  written_premium,
  policy_limit,
  updated_at AS valid_from,
  LEAD(updated_at) OVER (
    PARTITION BY policy_id ORDER BY endorsement_version ASC
  ) AS valid_to,
  LEAD(updated_at) OVER (
    PARTITION BY policy_id ORDER BY endorsement_version ASC
  ) IS NULL AS is_current
FROM dedup_policies;</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>3. Point-in-Time ("As-Of") Range Join — Matching Crash Date to Active Policy</span>
            <span class="badge badge-rose">Senior Favourite!</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>The Trap:</strong> Joining only <code>ON c.policy_id = p.policy_id</code> duplicates claims across every endorsement version! Adding the date-range check ensures a February crash uses v1 (£5M limit) while a July crash uses v2 (£6M limit).</p>
            <div class="code-wrap">
              <div class="code-header"><span>Query 3 — Point-in-Time SCD2 Join</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">SELECT
  c.claim_id,
  c.loss_date,
  p.endorsement_version AS governing_endorsement,
  p.deductible_gbp,
  p.policy_limit_gbp
FROM marsh_silver.claims_clean c
JOIN marsh_silver.policies_scd2 p
  ON c.policy_id = p.policy_id
 AND TIMESTAMP(c.loss_date) >= p.valid_from
 AND (TIMESTAMP(c.loss_date) < p.valid_to OR p.valid_to IS NULL);</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>4. Rolling 3-Year Loss Ratio &amp; YoY Change (<code>ROWS BETWEEN</code> + <code>LAG</code>)</span>
            <span class="badge badge-get">Time-Series SQL</span>
          </button>
          <div class="accordion-body">
            <div class="code-wrap">
              <div class="code-header"><span>Query 4 — Rolling Window &amp; YoY Deterioration</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">SELECT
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
  )) * 100, 2) AS yoy_delta_pts
FROM annual_client_perf;</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>5. Industry Sector Z-Score &amp; Percentile Ranking (Inferential Stats in SQL)</span>
            <span class="badge badge-post">Statistical SQL</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Plain English:</strong> A Z-Score tells a Marsh consultant how many standard deviations above the industry average a client sits (<code>Z &gt; 2.0</code> = extreme tail-risk outlier!).</p>
            <div class="code-wrap">
              <div class="code-header"><span>Query 5 — Sector Percentile &amp; Z-Score</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">SELECT
  client_id,
  industry_sector,
  total_insured_loss_gbp,
  ROUND(PERCENT_RANK() OVER (
    PARTITION BY industry_sector ORDER BY total_insured_loss_gbp
  ) * 100, 1) AS sector_loss_percentile,
  ROUND(
    SAFE_DIVIDE(
      total_insured_loss_gbp - AVG(total_insured_loss_gbp) OVER (PARTITION BY industry_sector),
      NULLIF(STDDEV_POP(total_insured_loss_gbp) OVER (PARTITION BY industry_sector), 0)
    ), 2
  ) AS sector_loss_zscore
FROM marsh_gold.client_risk_summary;</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>6. Actuarial Claims Development Cohort Triangle (IBNR Lag Buckets)</span>
            <span class="badge badge-bronze">Insurance Domain</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Plain English:</strong> Some claims get reported weeks after the accident ("Incurred But Not Reported" — IBNR). Pivoting losses into 7-day, 30-day, and 90-day reporting lag buckets is called a <strong>Loss Development Triangle</strong>.</p>
            <div class="code-wrap">
              <div class="code-header"><span>Query 6 — Loss Reporting Lag Triangle</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">SELECT
  DATE_TRUNC(loss_date, QUARTER) AS accident_quarter,
  SUM(CASE WHEN reporting_lag_days <= 7  THEN gross_incurred_gbp ELSE 0 END) AS reported_within_7d,
  SUM(CASE WHEN reporting_lag_days <= 30 THEN gross_incurred_gbp ELSE 0 END) AS reported_within_30d,
  SUM(CASE WHEN reporting_lag_days <= 90 THEN gross_incurred_gbp ELSE 0 END) AS reported_within_90d,
  SUM(gross_incurred_gbp) AS total_reported_to_date
FROM marsh_silver.claims_clean
GROUP BY accident_quarter
ORDER BY accident_quarter;</pre>
            </div>
          </div>
        </div>
      </div>
    `
  },
  {
    id: "m6-cloud-databricks-devops",
    num: "07",
    group: "Cloud, Databricks & DevOps",
    title: "GCP Hands-On ↔ Databricks & Docker Demystified",
    duration: "25 min",
    summary: "How your GCP build translates 1:1 to Databricks (Delta Lake, Unity Catalog, DLT), plus plain-English explanations of Docker and GitHub Actions CI/CD.",
    html: `
      <div class="section-block">
        <div class="section-title">🗺️ The Interview Rosetta Stone: GCP (What You Run) ↔ Databricks (What Marsh Uses)</div>
        <p style="color:var(--text-secondary); margin-bottom:12px;">The Marsh JD asks for <strong>Databricks &amp; Medallion Architecture</strong>. Because both GCP Dataproc and Databricks run <strong>Apache Spark</strong> under the hood, building on GCP teaches you the exact same architecture! Memorize this translation table:</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Pipeline Layer</th>
                <th>What You Run on GCP This Weekend</th>
                <th>Exact Databricks Term to Use in Interview</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Cloud File Storage</strong></td>
                <td>Google Cloud Storage (<code>gs://...-medallion/</code>)</td>
                <td>ADLS Gen2 / S3 managed via <strong>Unity Catalog External Volumes</strong></td>
              </tr>
              <tr>
                <td><strong>Spark Compute</strong></td>
                <td><strong>Dataproc Serverless</strong> (<code>pyspark_medallion_job.py</code>)</td>
                <td><strong>Databricks Lakeflow Jobs</strong> / Serverless Spark Compute</td>
              </tr>
              <tr>
                <td><strong>Storage Format</strong></td>
                <td>Parquet + BigQuery Partitioned Tables</td>
                <td><strong>Delta Lake</strong> (<code>.format("delta")</code>, <code>MERGE INTO</code>, Time Travel)</td>
              </tr>
              <tr>
                <td><strong>Quarantine Rules</strong></td>
                <td>PySpark filter → <code>silver/quarantine_claims</code></td>
                <td><strong>Delta Live Tables (DLT)</strong> <code>@dlt.expect_or_drop</code> / quarantine pattern</td>
              </tr>
              <tr>
                <td><strong>Governance &amp; Access</strong></td>
                <td>GCP IAM + BigQuery Datasets</td>
                <td><strong>Unity Catalog</strong> (3-level namespace: <code>catalog.schema.table</code>)</td>
              </tr>
              <tr>
                <td><strong>API Deployment</strong></td>
                <td><strong>FastAPI Docker Container on Cloud Run</strong></td>
                <td><strong>Databricks Apps</strong> / Mosaic AI Model Serving Endpoints</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🐳 Docker &amp; GitHub Actions — Explained Without Jargon!</div>
        <div class="grid-2">
          <div class="card">
            <h3>📦 What is Docker? (<code>Dockerfile</code>)</h3>
            <p style="margin-bottom:8px;">Have you ever sent an Excel macro or Python script to a colleague and it failed because they had a different version installed?</p>
            <p>A <strong>Dockerfile</strong> is a 6-line recipe that packs <strong>Linux + Python 3.11 + your libraries + your code</strong> into a sealed <strong>Container Image</strong>. Google Cloud Run takes that container and gives you a public <code>https://...</code> API link in 90 seconds—scaling down to ₹0 when nobody is calling it!</p>
          </div>
          <div class="card">
            <h3>🤖 What is CI/CD? (<code>.github/workflows/ci.yml</code>)</h3>
            <p style="margin-bottom:8px;"><strong>CI = Continuous Integration</strong>, <strong>CD = Continuous Deployment</strong>.</p>
            <p>In your repo, every time you run <code>git push</code>, two automated cloud workflows wake up on GitHub's servers:<br/>
            1. <code>ci.yml</code>: Installs Python, builds Bronze→Silver→Gold, and runs all <strong>12 pytest tests</strong>.<br/>
            2. <code>deploy-pages.yml</code>: Publishes this exact Learning Academy website live to the internet via <strong>GitHub Pages</strong>!</p>
          </div>
        </div>
      </div>
    `
  },
  {
    id: "m7-hands-on-labs",
    num: "08",
    group: "Hands-On Practical Build",
    title: "Step-by-Step Terminal Labs, GCP IAM, 14 Tests & Solutions",
    duration: "3–4 hrs Hands-On",
    summary: "Copy-paste terminal commands, live API ingestion, GCP project (YOUR_GCP_PROJECT_ID) IAM setup, all 14 automated Test Cases, and 5 Break-and-Fix Missions.",
    html: `
      <div class="tip-box">
        <strong>🛠️ Golden Rule of This Weekend:</strong> Don't just read! Open VS Code / Terminal, run the commands below, test in Postman, watch the 14 green checkmarks appear, and complete the <strong>5 Hands-On Missions</strong>.
      </div>

      <div class="section-block">
        <div class="section-title">⌨️ Step 1: Run Everything Locally + Pull Live APIs in 60 Seconds</div>
        <div class="code-wrap">
          <div class="code-header"><span>Terminal Commands (Mac / Linux / Windows Git Bash)</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
          <pre class="code-body"># 1. Create an isolated Python folder (.venv) so we don't mess up system Python
python3 -m venv .venv

# 2. Install FastAPI, DuckDB, HTTPX, Pytest & Google Cloud libraries inside .venv
.venv/bin/pip install -r requirements.txt

# 3. Call 3 real free live APIs (Frankfurter FX, Open-Meteo Weather, Google Discovery API)!
.venv/bin/python -m src.pipelines.live_api_ingest

# 4. Generate messy insurance files & run Bronze -> Silver -> Gold pipeline
.venv/bin/python -m src.pipelines.medallion_core

# 5. Run all 14 automated Data Quality, Insurance Math, Postman & API tests!
.venv/bin/pytest -v

# 6. Start your live API server locally, then test via Postman or http://127.0.0.1:8000/docs!
.venv/bin/uvicorn src.api.main:app --reload</pre>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🔐 Step 2: Your GCP Sandbox Project (<code>Learning and Development</code>) &amp; IAM Setup</div>
        <div class="card">
          <p style="margin-bottom:10px;">Use your dedicated Google Cloud sandbox project (replace <code>YOUR_GCP_PROJECT_ID</code> below with your real Project ID) where you have <strong>Project IAM Admin</strong>:</p>
          <p style="margin-bottom:10px;"><strong>🎓 Real Cloud Security Lesson (Great Interview Talking Point!):</strong> In enterprise GCP, <code>Project IAM Admin</code> lets you manage permissions, but doesn't automatically grant data/compute permissions until you bind <strong>Least-Privilege Roles</strong> (instead of risky blanket <code>Owner</code>). Run this once after installing Google Cloud SDK:</p>
          <div class="code-wrap">
            <div class="code-header"><span>One-Time GCP Login &amp; Least-Privilege IAM Role Binding</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
            <pre class="code-body"># 0. Set your GCP project ID before running the commands below
export PROJECT_ID="YOUR_GCP_PROJECT_ID"  # replace with your real project ID

# 1. Sign in to Google Cloud with your Google account
gcloud auth login
gcloud config set project "\${PROJECT_ID}"

# 2. Use your Project IAM Admin permission to grant yourself Least-Privilege DE roles
MY_EMAIL="$(gcloud config get-value account)"
for ROLE in \\
  roles/serviceusage.serviceUsageAdmin \\
  roles/storage.admin \\
  roles/bigquery.admin \\
  roles/dataproc.editor \\
  roles/run.admin \\
  roles/cloudbuild.builds.editor \\
  roles/artifactregistry.admin \\
  roles/iam.serviceAccountUser; do
  gcloud projects add-iam-policy-binding "\${PROJECT_ID}" \\
    --member="user:\${MY_EMAIL}" \\
    --role="\${ROLE}"
done

# 3. Deploy GCS Lakehouse + Dataproc Serverless PySpark + BigQuery + Cloud Run API!
./scripts/gcp_setup.sh "\${PROJECT_ID}"</pre>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">✅ What Do the 12 Automated Test Cases (<code>TC-01</code> to <code>TC-12</code>) Verify?</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Test ID</th><th>Category</th><th>What Bug Would Slip Into Production Without This Test?</th></tr>
            </thead>
            <tbody>
              <tr><td><code>TC-01</code></td><td><span class="badge badge-bronze">Bronze</span></td><td>Missing raw rows or missing SHA-256 <code>_row_hash</code> / <code>_ingested_at</code> audit trail</td></tr>
              <tr><td><code>TC-02</code></td><td><span class="badge badge-silver">Silver SCD2</span></td><td>Broker double-upload counted twice, or June £6M policy endorsement not marked <code>is_current=True</code></td></tr>
              <tr><td><code>TC-03</code></td><td><span class="badge badge-silver">Silver Dedup</span></td><td>Stale Feb claim reserve (£165k) used instead of latest May reserve update (£215k)</td></tr>
              <tr><td><code>TC-04</code></td><td><span class="badge badge-rose">Quarantine</span></td><td>Corrupt <code>-£45,000</code> claim or unknown orphan policy leaking into executive Loss Ratios</td></tr>
              <tr><td><code>TC-05</code></td><td><span class="badge badge-silver">FX Math</span></td><td>USD $650,000 treated as £650,000 GBP instead of converting at 0.79 → £513,500</td></tr>
              <tr><td><code>TC-06</code></td><td><span class="badge badge-gold">Deductible</span></td><td>£18,000 minor depot scratch paid by insurer despite £25,000 policy deductible (must be £0!)</td></tr>
              <tr><td><code>TC-07</code></td><td><span class="badge badge-gold">Policy Limit</span></td><td>€4.9M ransomware payout exceeding the €4.0M policy limit cap</td></tr>
              <tr><td><code>TC-08</code></td><td><span class="badge badge-gold">Statistics</span></td><td>1-claim client given 0% risk instead of Bühlmann credibility shrinkage toward 65% benchmark</td></tr>
              <tr><td><code>TC-09</code></td><td><span class="badge badge-gold">Simulation</span></td><td>Raising deductible failing to lower insurer loss or failing to yield positive premium credit</td></tr>
              <tr><td><code>TC-10</code></td><td><span class="badge badge-get">API /health</span></td><td>Broken database connection on Cloud Run startup</td></tr>
              <tr><td><code>TC-11</code></td><td><span class="badge badge-get">API 200/404</span></td><td>API returning HTTP 500 crash instead of clean HTTP 404 for unknown client IDs</td></tr>
              <tr><td><code>TC-12</code></td><td><span class="badge badge-post">API 422</span></td><td>Consultant entering an impossible £99M deductible higher than the £6M policy limit</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🧪 5 Hands-On "Break, Build &amp; Fix" Missions (With Solutions!)</div>
        <p style="color:var(--text-secondary); margin-bottom:12px;">Try each mission yourself first—click to reveal the exact solution if you get stuck:</p>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Mission 1: Plant a "Time-Travel" Claim Bug &amp; Write Test TC-13</span>
            <span class="badge badge-bronze">30 mins</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Task:</strong> Open <code>data/generator/generate_marsh_data.py</code> and add a claim where <code>loss_date</code> is <code>2026-05-10</code> but <code>reported_date</code> is <code>2026-05-01</code> (reported 9 days BEFORE the accident happened!). Run the pipeline and verify Silver routes it to <code>silver.quarantine_claims</code> with reason <code>REPORTED_BEFORE_LOSS_DATE</code>.</p>
            <div class="code-wrap">
              <div class="code-header"><span>Reference Test to Add in tests/test_pipeline_and_api.py</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">def test_tc13_time_travel_claim_quarantined(medallion_db):
    reasons = dict(medallion_db.execute("SELECT claim_id, quarantine_reason FROM silver.quarantine_claims").fetchall())
    assert reasons.get("CLM-5010") == "REPORTED_BEFORE_LOSS_DATE"</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Mission 2: Fix the Point-in-Time SCD Type 2 Bug in <code>medallion_core.py</code></span>
            <span class="badge badge-rose">45 mins • Huge Interview Story!</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Task:</strong> Look at <code>src/pipelines/medallion_core.py</code> around line 190. Right now <code>valid_events</code> joins <code>silver.policies_current</code>—meaning February's crash (<code>CLM-5001</code>) gets June's £6M limit instead of February's £5M limit! Upgrade that join to use <code>silver.policies_scd2</code> with a date range:</p>
            <div class="code-wrap">
              <div class="code-header"><span>Solution SQL Snippet for medallion_core.py</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">JOIN silver.policies_scd2 p
  ON c.policy_id = p.policy_id
 AND CAST(c.loss_date AS TIMESTAMPTZ) >= p.valid_from
 AND (CAST(c.loss_date AS TIMESTAMPTZ) < p.valid_to OR p.valid_to IS NULL)</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Mission 3: Build Your Own FastAPI Endpoint (<code>GET /api/v1/quarantine</code>)</span>
            <span class="badge badge-get">35 mins</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Task:</strong> Add a new menu item to <code>src/api/main.py</code> so Marsh Operations can view all quarantined claims via API, then test it in <code>http://127.0.0.1:8000/docs</code>!</p>
            <div class="code-wrap">
              <div class="code-header"><span>Solution Code for src/api/main.py</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">@app.get("/api/v1/quarantine")
def list_quarantined_claims():
    con = get_con()
    cur = con.execute(
        "SELECT claim_id, policy_id, paid_amount, quarantine_reason FROM silver.quarantine_claims"
    )
    cols = [d[0] for d in cur.description]
    return [dict(zip(cols, row)) for row in cur.fetchall()]</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Mission 4 &amp; 5: Run Distributed PySpark &amp; Deploy Cloud Run on GCP</span>
            <span class="badge badge-post">60 mins</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;">Once logged into GCP (<code>gcloud auth login</code>), run <code>./scripts/gcp_setup.sh YOUR_GCP_PROJECT_ID</code>. It uploads raw CSV/JSONL + live API snapshots to GCS, runs <code>pyspark_medallion_job.py</code> on <strong>Dataproc Serverless</strong> (Mumbai <code>asia-south1</code>), loads <strong>BigQuery Gold</strong>, and deploys your live <strong>Cloud Run API URL</strong>! Copy that Cloud Run URL into Postman's <code>{{base_url}}</code> variable to test live. After your interview, run <code>./scripts/gcp_cleanup.sh YOUR_GCP_PROJECT_ID</code> to delete everything cleanly.</p>
          </div>
        </div>
      </div>
    `
  },
  {
    id: "m8-weekend-plan-and-qa",
    num: "09",
    group: "Hands-On Practical Build",
    title: "Weekend Schedule & Marsh Interview Flashcards",
    duration: "Finish Sun 1:00 PM",
    summary: "Interactive Saturday + Sunday Morning checklist (saved in browser) and 12 real interview questions comparing Junior vs. Senior Marsh answers.",
    html: `
      <div class="section-block">
        <div class="section-title">🗓️ Hour-by-Hour Gameplan (Finish Confidently by Sunday 1:00 PM!)</div>
        <div class="grid-3">
          <div class="card">
            <span class="badge badge-bronze">Block 1 • Sat 9:00 AM – 12:00 PM</span>
            <h3 style="margin-top:8px;">Concepts + Local Pipeline</h3>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Read Modules 00, 01, 02 &amp; play with API + Insurance Simulators</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Clone repo locally, setup <code>.venv</code>, run <code>medallion_core</code> &amp; <code>pytest -v</code></span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Launch FastAPI locally &amp; click "Try it out" in Swagger UI (<code>/docs</code>)</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Complete <strong>Mission 1</strong> (Quarantine test) &amp; push to personal GitHub</span></label>
          </div>

          <div class="card">
            <span class="badge badge-silver">Block 2 • Sat 1:30 PM – 6:30 PM</span>
            <h3 style="margin-top:8px;">PySpark, SQL &amp; GCP Cloud</h3>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Study Module 04 (PySpark Skew/Broadcast) &amp; Module 05 (6 SQL Queries)</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Complete <strong>Mission 2</strong> (Fix Point-in-Time SCD Type 2 join)</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Run <code>./scripts/gcp_setup.sh</code> on GCP: Dataproc PySpark + BigQuery</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Execute the 6 complex SQL queries inside BigQuery Studio</span></label>
          </div>

          <div class="card">
            <span class="badge badge-gold">Block 3 • Sun 8:30 AM – 1:00 PM</span>
            <h3 style="margin-top:8px;">API Deploy &amp; Mock Interview</h3>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Complete <strong>Mission 3</strong> (Build <code>GET /api/v1/quarantine</code> endpoint)</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Verify live Cloud Run API URL &amp; GitHub Actions green checkmarks</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Practice 2-minute screen-share walkthrough of your GitHub repo</span></label>
            <label class="check-row"><input type="checkbox" class="sprint-cb" onchange="syncChecklist()"/><span class="check-text">Drill all 8 Interview Flashcards below out loud (without peeking!)</span></label>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🎤 Marsh Interview Flashcards (Junior Answer to Avoid vs. Winning Answer)</div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q1: "Explain Medallion Architecture and give a concrete example from a project you built."</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--rose);margin-bottom:6px;"><strong>❌ Weak Theory Answer:</strong> "Bronze is raw data, Silver is cleaned data, and Gold is aggregated data for BI."</p>
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "In my Commercial Risk Lakehouse, <strong>Bronze</strong> lands raw broker policy CSVs and nested claims JSONL webhooks into GCS untouched with SHA-256 <code>_row_hash</code> and <code>_ingested_at</code> for full replayability. <strong>Silver</strong> runs PySpark with explicit <code>StructType</code> schemas—flattening JSON, converting USD/EUR to GBP via a broadcast join, deduplicating late reserve updates with <code>ROW_NUMBER()</code>, tracking mid-term endorsements as SCD Type 2, and routing corrupt negative or orphan claims to <code>silver.quarantine_claims</code>. <strong>Gold</strong> calculates pro-rata Earned Premium, deductible/limit capped Insured Losses, and Bühlmann credibility-weighted risk tiers served via BigQuery and FastAPI."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q2: "What is an API, and how would you deploy a risk scoring model or data service for consultants?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "An API decouples consumers—like a Marsh consultant's portal or Power BI—from raw warehouse tables behind a versioned contract. In my project, I built a <strong>FastAPI</strong> service with <strong>Pydantic</strong> input validation: <code>GET /api/v1/clients/{id}/risk-profile</code> serves Gold risk scores, and <code>POST /api/v1/simulate-deductible</code> runs real-time deductible layer simulations while returning HTTP 422 if proposed deductibles exceed policy limits. I containerized it with Docker, tested it via FastAPI <code>TestClient</code> in GitHub Actions, and deployed it serverlessly to <strong>Cloud Run</strong> (equivalent to Databricks Apps / Model Serving)."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q3: "Your Spark job hangs at 199/200 tasks when joining claims and policies. How do you debug and solve it?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "In Spark UI under the Stages tab, if max task duration/shuffle read is 50x the median, we have <strong>partition skew</strong>—one large commercial client has millions of claims hashing to a single reducer. First, if the dimension table (like FX rates or active policies) is under ~50MB, I force a <strong>Broadcast Hash Join</strong> (<code>F.broadcast(dim)</code>) to eliminate shuffle entirely. Second, I verify <strong>Adaptive Query Execution</strong> (<code>spark.sql.adaptive.skewJoin.enabled=true</code>) is enabled in Spark 3+/Databricks. Third, for huge skewed fact-to-fact joins, I salt the join key into N buckets."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q4: "Why did you use SCD Type 2 for insurance policies instead of simply updating the row?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "Commercial fleets frequently add mid-term endorsements—say increasing coverage limit from £5M to £6M in June. If we overwrite the row (SCD Type 1), a claim that occurred back in February gets evaluated against June's £6M limit, overstating insurer liability. Using <code>LEAD()</code> window functions to maintain <code>valid_from</code> and <code>valid_to</code> timestamps allows a <strong>Point-in-Time As-Of Join</strong> on <code>loss_date</code>."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q5: "How do you handle duplicate or out-of-order webhook events in an incremental pipeline?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "Distributed ingestion guarantees at-least-once delivery, so duplicates and late updates are normal. First, Bronze keeps every raw event append-only. Second, Silver deduplicates deterministically using <code>QUALIFY ROW_NUMBER() OVER (PARTITION BY claim_id ORDER BY event_timestamp DESC) = 1</code>. Third, when writing into a Delta Lake / BigQuery target table incrementally, I use an idempotent <code>MERGE INTO target USING source ON target.claim_id = source.claim_id WHEN MATCHED AND source.event_timestamp > target.event_timestamp THEN UPDATE ...</code> so re-running a batch never double-counts losses."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q6: "You haven't worked in Databricks daily—how quickly can you ramp up?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "The core engineering primitives are identical: I already write native PySpark DataFrames with explicit <code>StructType</code> schemas, broadcast joins, window functions, and Spark SQL (<code>QUALIFY</code>, SCD2), and structure pipelines into Bronze, Silver, and Gold with quarantine expectations. Moving from Dataproc Serverless + Parquet/BigQuery to Databricks simply adds Delta Lake's <code>MERGE</code>/Time Travel transaction log, Unity Catalog's 3-level governance namespace, and Delta Live Tables decorators—which map 1:1 to what I built."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q7: "In insurance analytics, why is dividing Claims by Written Premium a mistake?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "Because of exposure timing mismatch! If a £1M annual policy bound 30 days ago already had a £100k claim, dividing £100k by £1M Written Premium makes it look like a 10% Loss Ratio—when in reality only ~1/12th (£83k) of that premium has been <strong>Earned</strong> so far (a 120% Loss Ratio!). You must pro-rate Earned Premium by elapsed policy days, and for low-volume clients apply credibility weighting so small samples don't distort pricing."</p>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>Q8: "Your current title is Data Analyst. Why should we hire you for Data Engineering in Risk Consulting?"</span>
            <span>▼</span>
          </button>
          <div class="accordion-body">
            <p style="color:var(--emerald);"><strong>✅ Winning Marsh Answer:</strong> "In Risk Consulting, pipelines aren't built in a vacuum—they feed actuarial models and CFO renewal recommendations. Pure backend engineers often miss subtle domain bugs like Written vs. Earned Premium, deductible caps, or sample-size noise. My Analytics background means I deeply understand stakeholder deliverables in SQL, Power BI, and Excel, and as my GitHub project demonstrates, I've combined that business intuition with production PySpark, Medallion data quality engineering, automated pytest CI/CD, and Cloud Run API deployment."</p>
          </div>
        </div>
      </div>
    `
  }
];
