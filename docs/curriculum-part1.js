window.GLOSSARY_TERMS = [
  { term: "API (Application Programming Interface)", analogy: "A Restaurant Waiter", def: "A messenger that takes a structured order (Request) from a user/dashboard, hands it to the Python backend/database (Kitchen), and brings back the exact answer in JSON (Response) without exposing the raw database." },
  { term: "Endpoint", analogy: "One Item on the Restaurant Menu", def: "A specific URL path on an API that does one job, e.g., GET /api/v1/clients/CLI-1001/risk-profile." },
  { term: "JSON & JSONL", analogy: "Digital Labeled Boxes", def: "JSON stores nested key-value data like {\"paid\": 45000, \"currency\": \"GBP\"}. JSONL (JSON Lines) puts one JSON event per line so Spark can split a 50GB file across 20 computers easily." },
  { term: "Medallion Architecture (Bronze / Silver / Gold)", analogy: "Water Treatment Plant", def: "Bronze = raw river water stored untouched; Silver = filtered, deduplicated, standardized water (toxic samples quarantined); Gold = bottled mineral water ready to drink (executive KPIs & APIs)." },
  { term: "PySpark", analogy: "20 Laptops Working as One Giant Brain", def: "Python library for Apache Spark. When a file is too huge for 1 laptop's Excel/Pandas RAM, PySpark slices it into 'Partitions' and processes them simultaneously across multiple cloud machines." },
  { term: "Parquet & Delta Lake", analogy: "ZIP-Compressed Columnar Filing Cabinet", def: "Unlike CSV (which reads every single column row-by-row), Parquet stores data by column and compresses it ~10x smaller. Delta Lake = Parquet files + a transaction log so updates never corrupt data." },
  { term: "Broadcast Join", analogy: "Photocopying a 1-Page Cheat Sheet for Every Worker", def: "When joining 100 million claims with a tiny 5-row currency table, Spark sends a copy of the tiny table to every machine instead of shuffling 100 million rows over the network." },
  { term: "Data Skew", analogy: "9 Supermarket Checkouts Empty, 1 Checkout has 500 Carts", def: "When 80% of records belong to one giant client ID, 1 Spark worker gets overloaded while 19 sit idle ('199/200 tasks done, 1 stuck'). Solved with Broadcast Joins, Spark AQE, or Key Salting." },
  { term: "SCD Type 2 (Slowly Changing Dimension)", analogy: "Bank Passbook vs. Overwriting Your Balance", def: "Instead of overwriting a policy's old £5M limit when it changes to £6M in June, SCD2 keeps BOTH rows with valid_from and valid_to dates so February's crash is judged against February's £5M limit." },
  { term: "Idempotency", analogy: "Pressing an Elevator Button 5 Times", def: "Running the exact same data pipeline 3 times in a row produces the exact same clean result—never double-counting rows or money." },
  { term: "Dead-Letter / Quarantine Table", analogy: "Airport Security Secondary Inspection Room", def: "Instead of crashing the whole pipeline or silently deleting corrupt rows (like negative -£45k claims), bad rows are diverted into silver.quarantine_claims with a reason tag." },
  { term: "Docker Container", analogy: "Sealed Shipping Container", def: "Bundles your Python version, libraries, and code into one portable box so it runs identically on your laptop and on Google Cloud Run." },
  { term: "CI/CD (GitHub Actions)", analogy: "Automated Factory Quality Inspector", def: "Every time you git push code to GitHub, a cloud robot automatically boots up, runs your pipeline, and executes all 12 pytest checks to catch bugs immediately." },
  { term: "Loss Ratio (Insurance)", analogy: "Claims Out vs. Premiums In", def: "Incurred Losses divided by Earned Premium. Around 60–65% is healthy in commercial insurance; >80% means the insurer is losing money after expenses." },
  { term: "Earned vs. Written Premium", analogy: "Netflix Annual Subscription Recognized Month-by-Month", def: "If a client pays £365k on Jan 1 for a full year, by July 1 only ~50% (£182.5k) is 'Earned'. Always divide claims by Earned Premium!" }
];

window.MODULES_PART_1 = [
  {
    id: "m0-welcome",
    num: "00",
    group: "Start Here (Zero Jargon)",
    title: "From Data Analyst to Marsh Data Engineer",
    duration: "20 min read",
    summary: "How your current Data Analytics skills map to Data Engineering, what changes at scale, and the 60-second story you'll tell at Marsh.",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">💡 First Things First: Don't Be Intimidated by Engineering Buzzwords!</div>
        <p>As a <strong>Data Analyst</strong>, you already know the hardest part of Marsh's job: <em>how data turns into business decisions</em> (SQL, KPIs, Excel/Power BI, spotting weird numbers). A <strong>Data Engineer</strong> simply builds the <strong>automated plumbing, quality gates, and delivery trucks (APIs)</strong> so that messy files turn into clean numbers reliably every morning—even when data grows from 50,000 rows to 500 million rows.</p>
      </div>

      <div class="section-block">
        <div class="section-title">🔄 Visual Mental Bridge: What You Do Today vs. What You'll Say in the Interview</div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Everyday Situation</th>
                <th>What a Data Analyst Does (Excel / Power BI)</th>
                <th>What a Data Engineer Builds (Your New Superpower!)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>3 files arrive every morning</strong></td>
                <td>Download CSV from email, open Power Query, click "Refresh"</td>
                <td>Automated <strong>Ingestion Pipeline</strong> lands raw files in Cloud Storage (<strong>Bronze Layer</strong>) with timestamps</td>
              </tr>
              <tr>
                <td><strong>Broker accidentally uploaded the same policy twice</strong></td>
                <td>Click "Remove Duplicates" in Excel</td>
                <td>Write an <strong>Idempotent Window Deduplication</strong> (<code>ROW_NUMBER() OVER (PARTITION BY ...)</code>) in PySpark/SQL</td>
              </tr>
              <tr>
                <td><strong>One row has a corrupt <code>-£45,000</code> claim</strong></td>
                <td>Add a Power BI visual filter <code>paid_amount &gt; 0</code> (hides the problem!)</td>
                <td>Route bad rows into a <strong>Quarantine / Dead-Letter Table</strong> (<code>silver.quarantine_claims</code>) with a reason tag so Finance can investigate</td>
              </tr>
              <tr>
                <td><strong>Policy limit changed from £5M to £6M in June</strong></td>
                <td>VLOOKUP grabs the latest £6M limit (wrongly gives £6M coverage to February's crash!)</td>
                <td>Build an <strong>SCD Type 2 History Table</strong> (<code>valid_from</code>, <code>valid_to</code>) so every claim matches the policy active on its exact crash date</td>
              </tr>
              <tr>
                <td><strong>Consultant wants live what-if numbers on a client call</strong></td>
                <td>Email them an Excel macro spreadsheet</td>
                <td>Deploy a <strong>REST API</strong> (FastAPI on Cloud Run) that calculates the answer in 30 milliseconds over a web link</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🏢 Who is Marsh, and What Are We Building This Weekend?</div>
        <div class="grid-2">
          <div class="card">
            <h3>🌍 About Marsh (Pune — Yerawada)</h3>
            <p style="margin-bottom:10px;"><strong>Marsh</strong> (formerly Marsh McLennan, NYSE: MRSH, $27B revenue) is the world's #1 insurance broker and risk advisor. When giant companies (logistics fleets, retail chains, factories, banks) buy insurance against fires, cyberattacks, floods, or truck crashes, Marsh's <strong>Risk Consulting &amp; UK Analytics</strong> team uses data + statistics to:</p>
            <ul>
              <li>Calculate whether a client's claims are unusually high (<strong>Loss Ratio</strong>)</li>
              <li>Predict next year's expected losses (<strong>Risk Modelling</strong>)</li>
              <li>Advise the CFO: <em>"If you raise your deductible from £25k to £50k, you'll save £49k on insurance premiums!"</em></li>
            </ul>
          </div>
          <div class="card">
            <h3>🚀 Your Weekend Portfolio Project</h3>
            <p style="margin-bottom:10px;">Instead of memorizing dry definitions, by <strong>Sunday 1:00 PM</strong> you will have built and deployed on your own GitHub + Google Cloud:</p>
            <ul>
              <li><strong>Bronze → Silver → Gold Medallion Pipeline</strong> processing messy UK Commercial Insurance policies &amp; claims</li>
              <li><strong>PySpark Distributed Job</strong> running on Google Cloud Dataproc Serverless</li>
              <li><strong>6 Advanced SQL Queries</strong> running on Google BigQuery</li>
              <li><strong>Bühlmann Statistical Risk Model</strong> + <strong>Live FastAPI Server</strong> on Google Cloud Run</li>
              <li><strong>12 Automated Pytest Checks</strong> running automatically in GitHub Actions</li>
            </ul>
          </div>
        </div>
      </div>
    `
  },
  {
    id: "m1-api-zero-to-hero",
    num: "01",
    group: "Start Here (Zero Jargon)",
    title: "What is an API? (Visual Guide + Live Simulator)",
    duration: "30 min + Live Play",
    summary: "Never built or used an API before? Understand HTTP, GET vs POST, JSON, Status Codes, and FastAPI in 15 minutes—and fire live simulated API requests right below!",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">🍽️ Real-Life Analogy: An API is Simply a Restaurant Waiter</div>
        <p>Imagine walking into a restaurant. You are <strong>not allowed</strong> to walk into the kitchen, open the fridge, and cook directly on the stove (just like external apps, websites, or Marsh consultants shouldn't touch your raw BigQuery/Spark database directly—they might break it or see confidential data!).<br/><br/>
        Instead:<br/>
        • <strong>You (The Customer)</strong> = Power BI, a Mobile App, or a Marsh Consultant's Web Portal.<br/>
        • <strong>The Menu</strong> = API Documentation (Swagger UI at <code>/docs</code>) listing exactly what you are allowed to ask for.<br/>
        • <strong>The Waiter (The API)</strong> = Takes your structured order, checks if it makes sense, walks to the kitchen, and brings back your dish.<br/>
        • <strong>The Kitchen</strong> = Your Python code + Gold Medallion Database calculating the Risk Score.</p>
      </div>

      <div class="section-block">
        <div class="section-title">📦 The 4 Building Blocks of Every API Call</div>
        <div class="grid-4">
          <div class="card">
            <span class="badge badge-get">1. Method (Verb)</span>
            <h3 style="margin-top:8px;">GET vs. POST</h3>
            <p><strong>GET</strong> = "Just read and show me data" (like checking a client's risk profile).<br/><strong>POST</strong> = "Here is an input JSON payload—compute something or save it" (like running a what-if deductible simulation).</p>
          </div>
          <div class="card">
            <span class="badge badge-silver">2. Endpoint (URL)</span>
            <h3 style="margin-top:8px;">The Address</h3>
            <p>Where you send the request:<br/><code class="mono" style="font-size:12px;">/api/v1/clients/CLI-1005/risk-profile</code><br/>Notice <code>CLI-1005</code> is a variable right inside the URL path!</p>
          </div>
          <div class="card">
            <span class="badge badge-gold">3. JSON Payload</span>
            <h3 style="margin-top:8px;">Universal Language</h3>
            <p>APIs don't send Excel files—they send lightweight text called <strong>JSON</strong>:<br/><code class="mono" style="font-size:12px;">{"client_id": "CLI-1001", "deductible": 50000}</code></p>
          </div>
          <div class="card">
            <span class="badge badge-rose">4. Status Code</span>
            <h3 style="margin-top:8px;">3-Digit Receipt</h3>
            <p><strong>200 OK</strong> = Worked!<br/><strong>404 Not Found</strong> = Unknown client ID.<br/><strong>422 Unprocessable</strong> = Invalid input (e.g. negative deductible).<br/><strong>500 Error</strong> = Our Python code crashed.</p>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🎮 Try It Yourself: Live Marsh Risk API Simulator</div>
        <p style="color:var(--text-secondary); margin-bottom:12px;">Pick any real endpoint from your project below and click <strong>▶ Send API Request</strong> to watch how the Waiter (FastAPI) validates the request, queries Gold data, and returns JSON!</p>
        <div class="api-console">
          <div class="api-bar">
            <select id="sim-endpoint" class="api-select" onchange="onEndpointSelect()">
              <option value="health">GET  /health  (Check if API & Database are alive)</option>
              <option value="profile_ok">GET  /api/v1/clients/CLI-1005/risk-profile  (Fetch Midland Retail Risk Score)</option>
              <option value="profile_404">GET  /api/v1/clients/CLI-9999/risk-profile  (Test Unknown Client -> 404 Error!)</option>
              <option value="sim_ok">POST /api/v1/simulate-deductible  (Simulate raising deductible £25k -> £50k)</option>
              <option value="sim_422">POST /api/v1/simulate-deductible  (Bad Input: £99M deductible > £6M Policy Limit -> 422!)</option>
            </select>
            <button class="action-btn primary" onclick="fireSimulatedApi()">▶ Send API Request</button>
          </div>

          <div id="api-req-preview" class="code-wrap" style="margin-top:0;">
            <div class="code-header"><span>OUTGOING HTTP REQUEST</span><span id="req-method-label">GET</span></div>
            <pre class="code-body" id="api-req-body">GET https://marsh-risk-api.run.app/health</pre>
          </div>

          <div class="api-pipeline-anim">
            <div class="hop-box" id="hop-1"><strong>1. Client App</strong><br/><span style="color:var(--muted)">Consultant Portal</span></div>
            <div class="hop-box" id="hop-2"><strong>2. FastAPI + Pydantic</strong><br/><span style="color:var(--muted)">Input Guardrail</span></div>
            <div class="hop-box" id="hop-3"><strong>3. Gold Risk Mart</strong><br/><span style="color:var(--muted)">SQL / Risk Scorer</span></div>
            <div class="hop-box" id="hop-4"><strong>4. JSON Response</strong><br/><span style="color:var(--muted)">Returned in ~25ms</span></div>
          </div>

          <div class="code-wrap">
            <div class="code-header">
              <span>SERVER HTTP RESPONSE</span>
              <span id="api-status-pill" class="badge badge-get">Ready — Click Send Above</span>
            </div>
            <pre class="code-body" id="api-resp-body">// Click "▶ Send API Request" to watch the API execute step-by-step!</pre>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🐍 How Does Python Turn Into an API? (Just 18 Lines of FastAPI!)</div>
        <p style="color:var(--text-secondary); margin-bottom:10px;">Look at actual code from your repo's <code>src/api/main.py</code>. Notice how readable it is:</p>
        <div class="code-wrap">
          <div class="code-header"><span>src/api/main.py (Annotated in Plain English)</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
          <pre class="code-body">from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

# 1. Create the web application ("Open the restaurant")
app = FastAPI(title="Marsh Commercial Risk API")

# 2. Pydantic Model = Automatic Bouncer! Rejects negative numbers BEFORE running math
class DeductibleSimulationRequest(BaseModel):
    client_id: str
    proposed_deductible_gbp: float = Field(..., gt=0)  # gt=0 means MUST be > 0!

# 3. @app.get(...) creates a GET menu item. {client_id} is grabbed from the URL!
@app.get("/api/v1/clients/{client_id}/risk-profile")
def get_client_risk_profile(client_id: str):
    row = db.execute("SELECT * FROM gold.client_risk_summary WHERE client_id = ?", [client_id]).fetchone()
    if not row:
        # Return clean HTTP 404 instead of crashing!
        raise HTTPException(status_code=404, detail=f"Client {client_id} not found")
    return dict(row)  # FastAPI automatically converts Python dict -> JSON!</pre>
        </div>
        <div class="tip-box">
          <strong>🎯 Interview Bonus Tip:</strong> When you run FastAPI (<code>uvicorn src.api.main:app --reload</code>) and open <code>http://127.0.0.1:8000/docs</code> in Chrome, FastAPI <strong>automatically builds a visual interactive webpage (Swagger UI)</strong> for your API with zero HTML/CSS code! Mentioning <em>"FastAPI + Pydantic validation + automatic OpenAPI/Swagger docs deployed on Cloud Run"</em> sounds 100% like an experienced engineer.
        </div>
      </div>
    `
  },
  {
    id: "m1b-postman-google-apis",
    num: "02",
    group: "Start Here (Zero Jargon)",
    title: "Postman Step-by-Step + Free Google & Public APIs",
    duration: "35 min Hands-On",
    summary: "Learn Postman from zero! Import our ready-made 13-request collection, call live FX, UK Weather, and Free Google REST APIs, and even run BigQuery SQL straight from Postman!",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">🚀 What is Postman, and Why Does Every Engineer Use It?</div>
        <p>Chrome's address bar can only send simple <strong>GET</strong> requests—it can't easily attach <strong>JSON bodies (POST)</strong> or secret <strong>Authorization tokens</strong>. <strong>Postman</strong> is simply a cockpit for testing any API before writing Python code!<br/><br/>
        Even better: Data Engineers use APIs in <strong>TWO directions</strong>:<br/>
        1. <strong>Inbound (Ingestion):</strong> Calling external APIs (Live FX rates, Weather hazard feeds, Google APIs) to pull JSON into our <strong>Bronze Layer</strong> (<code>src/pipelines/live_api_ingest.py</code>).<br/>
        2. <strong>Outbound (Serving):</strong> Testing our own <strong>FastAPI</strong> Risk server locally and on Cloud Run.</p>
      </div>

      <div class="section-block">
        <div class="section-title">📥 Step 1: Import All 13 Ready-Made Requests Into Postman (10 Seconds!)</div>
        <div class="card">
          <p style="margin-bottom:14px;">We built a complete Postman Collection for you with <strong>3 guided folders</strong>. Download the file below and drag-and-drop it straight into Postman's <strong>Import</strong> box:</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <a class="action-btn primary" href="./Marsh_DE_Bootcamp_Postman_Collection.json" download="Marsh_DE_Bootcamp_Postman_Collection.json">⬇ Download Postman Collection (.json)</a>
          </div>
          <ol>
            <li>Open <strong>Postman</strong> → click <strong>Import</strong> (top-left next to "My Workspace").</li>
            <li>Drag and drop <code>Marsh_DE_Bootcamp_Postman_Collection.json</code> into the <em>"Drop anywhere to import"</em> window.</li>
            <li>You will immediately see <strong>Marsh DE Bootcamp — Public, Google &amp; Risk Consulting APIs</strong> in your left Collections sidebar!</li>
          </ol>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🌍 Step 2: Folder 1 — Call 5 Free Live &amp; Google Public APIs (Zero Key Needed!)</div>
        <p style="color:var(--text-secondary);margin-bottom:12px;">Click any of these in Postman (or paste the <code>curl</code> command directly into Postman's Import box!) and hit the blue <strong>Send</strong> button:</p>

        <div class="accordion open">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>1. Live Currency Exchange API (GBP → USD, EUR, CAD, INR)</span>
            <span class="badge badge-get">Zero Auth • Real ECB Data</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Why it connects to Marsh:</strong> Remember how our policies arrive in USD and EUR? In production, <code>src/pipelines/live_api_ingest.py</code> calls this exact endpoint daily to fetch live FX rates into Bronze!</p>
            <div class="code-wrap">
              <div class="code-header"><span>Paste into Postman Import or Terminal</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">curl -X GET "https://api.frankfurter.dev/v1/latest?base=GBP&symbols=USD,EUR,CAD,INR"</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>2. Free Google API #1 — Google Books REST API (Nested JSON Practice)</span>
            <span class="badge badge-get">googleapis.com • No Key</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>What to inspect in Postman's Response pane:</strong> Notice how Google returns a nested JSON array: <code>items[0].volumeInfo.title</code>. Flattening nested structures like <code>items[].volumeInfo</code> is exactly what we do in PySpark Silver!</p>
            <div class="code-wrap">
              <div class="code-header"><span>Google Books Public API cURL</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">curl -X GET "https://www.googleapis.com/books/v1/volumes?q=actuarial+risk+insurance&maxResults=3"</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>3. Free Google API #2 — Google Cloud API Discovery Service (BigQuery Spec)</span>
            <span class="badge badge-get">discovery.googleapis.com</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;"><strong>Cool Engineering Secret:</strong> How do Python libraries like <code>google-cloud-bigquery</code> know what URLs Google Cloud uses? They ask Google's free public Discovery API!</p>
            <div class="code-wrap">
              <div class="code-header"><span>Google Discovery API cURL</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">curl -X GET "https://discovery.googleapis.com/discovery/v1/apis?name=bigquery&preferred=true"</pre>
            </div>
          </div>
        </div>

        <div class="accordion">
          <button class="accordion-head" onclick="toggleAcc(this)">
            <span>4. Live UK Flood &amp; Wind-Gust Hazard API (Open-Meteo Manchester)</span>
            <span class="badge badge-get">Property Risk Telemetry</span>
          </button>
          <div class="accordion-body">
            <p style="margin-bottom:8px;">Returns 7-day daily rainfall (<code>precipitation_sum</code>) and storm gusts for Midland Retail Group's Manchester warehouse coordinates—zero API key required.</p>
            <div class="code-wrap">
              <div class="code-header"><span>Open-Meteo Hazard API cURL</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
              <pre class="code-body">curl -X GET "https://api.open-meteo.com/v1/forecast?latitude=53.4808&longitude=-2.2426&daily=precipitation_sum,wind_gusts_10m_max&timezone=Europe/London"</pre>
            </div>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">☁️ Step 3: Folder 2 — Query Google BigQuery &amp; Cloud Storage Straight From Postman!</div>
        <div class="card">
          <p style="margin-bottom:10px;">Want an unforgettable "Aha!" moment? Even Google Cloud Console is just a pretty website calling Google REST APIs! Here is how you call <strong>Google BigQuery's REST API</strong> directly from Postman on project <code>YOUR_GCP_PROJECT_ID</code>:</p>
          <ol>
            <li>In your laptop terminal (after <code>gcloud auth login</code>), run:<br/><code>gcloud auth print-access-token</code></li>
            <li>Copy the temporary 60-minute token printed in terminal.</li>
            <li>In Postman, click our Collection name → click the <strong>Variables</strong> tab → paste your token into <code>gcp_token</code> and replace <code>YOUR_GCP_PROJECT_ID</code> in <code>gcp_project_id</code> with your own GCP Project ID, then press <strong>Save</strong>.</li>
            <li>Open request <strong>2.2 Google BigQuery REST API — Execute Live SQL Over HTTP!</strong> and click <strong>Send</strong>!</li>
          </ol>
          <div class="code-wrap">
            <div class="code-header"><span>POST https://bigquery.googleapis.com/bigquery/v2/projects/YOUR_GCP_PROJECT_ID/queries</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
            <pre class="code-body">{
  "query": "SELECT 'Marsh DE Bootcamp' AS platform, CURRENT_TIMESTAMP() AS executed_at, 65.0 AS target_loss_ratio_pct",
  "useLegacySql": false
}</pre>
          </div>
          <p style="margin-top:8px;">🎯 <strong>What you just learned:</strong> Authentication (<code>Bearer Token</code> in HTTP Header) + sending a SQL query inside a <code>POST</code> JSON body + receiving rows back as JSON!</p>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🔄 Step 4: Folder 3 — Switch 1 Variable (<code>{{base_url}}</code>) Between Laptop &amp; Cloud Run!</div>
        <div class="tip-box">
          Notice in Postman's right-hand onboarding guide: <em>"Instead of hardcoding a URL in every request, store it as <code>{{base_url}}</code>!"</em><br/>
          • While testing on your laptop, keep <code>base_url = http://127.0.0.1:8000</code> and run all 6 requests in <strong>Folder 3</strong>.<br/>
          • Once you deploy to Google Cloud Run on Sunday morning, simply change <code>base_url</code> to your public <code>https://marsh-risk-api-...run.app</code> link—and all 6 Postman requests instantly test your live cloud production server!
        </div>
      </div>
    `
  },
  {
    id: "m2-marsh-insurance-domain",
    num: "03",
    group: "Domain & Architecture",
    title: "Commercial Insurance & Risk Math (Visual Simulator)",
    duration: "25 min + Calculator",
    summary: "Understand Premiums, Claims, Reserves, Deductibles, Policy Limits, Loss Ratio, and Bühlmann Credibility Statistics visually.",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">🚛 Real-Life Story: Severn Logistics PLC Insures 500 Delivery Trucks</div>
        <p>Severn Logistics buys a <strong>Commercial Fleet Policy</strong> from an insurer through Marsh on Jan 1:<br/>
        • <strong>Written Premium:</strong> £480,000 for the full year.<br/>
        • <strong>Deductible (Self-Insured Retention):</strong> £25,000 per crash (Severn pays the first £25k themselves—keeps small scratches out of insurance!).<br/>
        • <strong>Policy Limit (Cap):</strong> £1,000,000 max payout by the insurer.<br/><br/>
        In February, a highway pile-up causes <strong>£215,000</strong> in total damage: £135,000 already paid to repair shops (<strong>Paid Loss</strong>) + £80,000 set aside for an open legal bill (<strong>Case Reserve</strong>).<br/>
        👉 <strong>Gross Incurred Loss</strong> = £135k + £80k = <strong>£215,000</strong>.<br/>
        👉 Severn pays the first <strong>£25,000</strong> (Deductible), and the Insurer pays the remaining <strong>£190,000</strong> (Insured Loss)!</p>
      </div>

      <div class="section-block">
        <div class="section-title">🧮 Interactive Insurance Layer & Credibility Risk Calculator</div>
        <div class="card">
          <p style="margin-bottom:14px;">Drag the sliders below! Watch the visual bar split the crash cost between <strong>Client Retained (Deductible)</strong>, <strong>Insurer Payout</strong>, and <strong>Uninsured Excess Over Limit</strong>:</p>
          <div class="grid-2">
            <div>
              <label style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span>Gross Crash / Claim Cost (£)</span><span id="d-claim" class="mono">£215,000</span></label>
              <input type="range" id="s-claim" min="10000" max="1500000" step="5000" value="215000" style="width:100%;margin:6px 0 14px;accent-color:var(--brand)" oninput="calcDomainSim()" />

              <label style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span>Policy Deductible (£)</span><span id="d-ded" class="mono">£25,000</span></label>
              <input type="range" id="s-ded" min="0" max="200000" step="5000" value="25000" style="width:100%;margin:6px 0 14px;accent-color:var(--amber)" oninput="calcDomainSim()" />

              <label style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span>Policy Limit Cap (£)</span><span id="d-lim" class="mono">£800,000</span></label>
              <input type="range" id="s-lim" min="100000" max="1200000" step="50000" value="800000" style="width:100%;margin:6px 0 14px;accent-color:var(--indigo)" oninput="calcDomainSim()" />
            </div>
            <div>
              <label style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span>Annual Earned Premium (£)</span><span id="d-prem" class="mono">£300,000</span></label>
              <input type="range" id="s-prem" min="50000" max="1000000" step="25000" value="300000" style="width:100%;margin:6px 0 14px;accent-color:var(--emerald)" oninput="calcDomainSim()" />

              <label style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;"><span>3-Year Claim Count (Sample Size n)</span><span id="d-n" class="mono">12 claims</span></label>
              <input type="range" id="s-n" min="1" max="48" step="1" value="12" style="width:100%;margin:6px 0 14px;accent-color:var(--brand)" oninput="calcDomainSim()" />

              <div style="font-size:12.5px;color:var(--muted);padding:8px 10px;background:var(--bg-elev);border-radius:8px;">
                <strong>Formula:</strong> <code>Insured = MIN(MAX(Gross - Deductible, 0), Limit)</code>
              </div>
            </div>
          </div>

          <div class="layer-bar">
            <div id="bar-ded" class="layer-seg" style="background:#d97706;width:12%">Deductible</div>
            <div id="bar-ins" class="layer-seg" style="background:#0284c7;width:88%">Insurer Pays</div>
            <div id="bar-exc" class="layer-seg" style="background:#e11d48;width:0%">Over Limit</div>
          </div>

          <div class="grid-4" style="margin-top:14px;">
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;border:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);text-transform:uppercase;">Insurer Pays</div>
              <div id="v-ins" class="mono" style="font-size:19px;font-weight:800;color:var(--brand)">£190,000</div>
            </div>
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;border:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);text-transform:uppercase;">Client Retains</div>
              <div id="v-ret" class="mono" style="font-size:19px;font-weight:800;color:var(--amber)">£25,000</div>
            </div>
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;border:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);text-transform:uppercase;">Raw Loss Ratio</div>
              <div id="v-lr" class="mono" style="font-size:19px;font-weight:800;">63.3%</div>
            </div>
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;border:1px solid var(--border);">
              <div style="font-size:11px;color:var(--muted);text-transform:uppercase;">Credibility Blended LR</div>
              <div id="v-blr" class="mono" style="font-size:19px;font-weight:800;color:var(--emerald)">64.2%</div>
            </div>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">📈 Why Did the JD Mention "Inferential Statistics & Risk Modelling"?</div>
        <div class="card">
          <h3>Bühlmann Credibility Weighting — Explained in 30 Seconds!</h3>
          <p style="margin-bottom:10px;">Suppose a tiny bakery had <strong>0 claims</strong> this year (0% Loss Ratio). Should Marsh tell the insurer their risk next year is literally <strong>£0</strong>? Of course not—they just got lucky on a tiny sample size!</p>
          <p style="margin-bottom:10px;">In actuarial statistics (implemented in your repo's <code>src/models/risk_scorer.py</code>), we blend the client's own Loss Ratio with the 65% industry benchmark using a <strong>Credibility Factor <code>Z = n / (n + k)</code></strong> (where <code>n</code> = historical claim count and <code>k = 12</code>):</p>
          <ul>
            <li><strong>Tiny client (<code>n = 1</code> claim):</strong> <code>Z = 1 / 13 = 0.08</code> → We trust 8% client data + 92% industry benchmark!</li>
            <li><strong>Huge fleet client (<code>n = 36</code> claims):</strong> <code>Z = 36 / 48 = 0.75</code> → Statistically credible sample! We put 75% weight on their own loss history.</li>
          </ul>
        </div>
      </div>
    `
  },
  {
    id: "m3-medallion-architecture",
    num: "04",
    group: "Domain & Architecture",
    title: "Medallion Architecture (Bronze → Silver → Gold)",
    duration: "30 min + Bug Inspector",
    summary: "Why every modern data team (and Databricks!) splits pipelines into Bronze, Silver, and Gold—plus click through the 4 real bugs planted in our dataset.",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">🚰 Real-Life Analogy: Municipal Water Treatment Plant</div>
        <p>Why not dump raw CSV files straight into Power BI? Because when a broker changes a date format or sends duplicate rows, every dashboard breaks—and if you edited the CSV in-place, you destroyed the original evidence!<br/><br/>
        • <strong>🥉 BRONZE (Raw Storage Tank):</strong> Save an exact, untouched copy of whatever arrived, stamped with <code>_ingested_at</code> and a fingerprint (<code>_row_hash</code>). If our Silver code has a bug tomorrow, we can replay from Bronze anytime!<br/>
        • <strong>🥈 SILVER (Filtered &amp; Lab-Tested Water):</strong> Fix data types, flatten nested JSON, convert USD/EUR → GBP, deduplicate repeated events, and divert toxic rows into a <strong>Quarantine Tank</strong>.<br/>
        • <strong>🥇 GOLD (Bottled Drinking Water):</strong> Pre-joined, business-ready summary tables (Earned Premium, Loss Ratio, Risk Tier) tailored for fast dashboards and APIs.</p>
      </div>

      <div class="section-block">
        <div class="section-title">🔍 Interactive Bug Inspector: Click Each Planted Bug in Our Project!</div>
        <div class="flow-diagram">
          <div class="flow-step active" onclick="showBug(0, this)">
            <span class="badge badge-bronze">Bug #1</span>
            <h3 style="font-size:14px;margin-top:6px;">Duplicate Broker Upload</h3>
            <p style="font-size:12px;color:var(--muted)">Exact row uploaded twice</p>
          </div>
          <div class="flow-step" onclick="showBug(1, this)">
            <span class="badge badge-silver">Bug #2</span>
            <h3 style="font-size:14px;margin-top:6px;">Late Claim Reserve Update</h3>
            <p style="font-size:12px;color:var(--muted)">2 events for CLM-5001</p>
          </div>
          <div class="flow-step" onclick="showBug(2, this)">
            <span class="badge badge-rose">Bug #3</span>
            <h3 style="font-size:14px;margin-top:6px;">Corrupt -£45k &amp; Orphan ID</h3>
            <p style="font-size:12px;color:var(--muted)">Quarantine Dead-Letter</p>
          </div>
          <div class="flow-step" onclick="showBug(3, this)">
            <span class="badge badge-gold">Bug #4</span>
            <h3 style="font-size:14px;margin-top:6px;">Mid-Year Policy Endorsement</h3>
            <p style="font-size:12px;color:var(--muted)">£5M limit raised to £6M</p>
          </div>
        </div>

        <div id="bug-viewer" class="card" style="background:var(--bg-elev);"></div>
      </div>

      <div class="section-block">
        <div class="section-title">🗜️ Quick Concept: Why Do Data Engineers Hate CSVs and Love Parquet / Delta Lake?</div>
        <div class="grid-2">
          <div class="card">
            <h3>📄 CSV (Row-by-Row Text)</h3>
            <ul>
              <li>No data types saved—<code>"00123"</code> turns into number <code>123</code>!</li>
              <li>If a table has 100 columns and you only run <code>SELECT SUM(paid_amount)</code>, the computer still has to read <strong>all 100 columns</strong> of every line.</li>
              <li>10 GB file = slow &amp; expensive in BigQuery/Spark.</li>
            </ul>
          </div>
          <div class="card">
            <h3>⚡ Parquet &amp; Delta Lake (Columnar Binary)</h3>
            <ul>
              <li>Stores data <strong>column-by-column</strong> with strict types baked inside the file header.</li>
              <li><code>SELECT SUM(paid_amount)</code> skips 99 columns completely and reads only the 1% of disk holding <code>paid_amount</code>!</li>
              <li><strong>Delta Lake</strong> (Databricks' default format) = Parquet files + a JSON <code>_delta_log</code> folder enabling ACID updates, merges, and Time Travel!</li>
            </ul>
          </div>
        </div>
      </div>
    `
  },
  {
    id: "m4-pyspark-mastery",
    num: "05",
    group: "Engineering Core (PySpark & SQL)",
    title: "PySpark From Scratch (Partitions, Skew & Joins)",
    duration: "40 min",
    summary: "Understand how Apache Spark distributes huge datasets across cloud machines, Lazy Evaluation, Broadcast Joins, Data Skew, and Window Deduplication.",
    html: `
      <div class="analogy-box">
        <div class="analogy-title">👨‍🍳 Real-Life Analogy: 1 Chef Chopping 10,000 Onions vs. 1 Head Chef + 20 Sous-Chefs</div>
        <p><strong>Pandas / Excel</strong> runs on <strong>1 single CPU/RAM</strong>. Give it a 60 GB insurance claims file on a 16 GB laptop and it crashes with <code>MemoryError</code>.<br/><br/>
        <strong>PySpark</strong> has:<br/>
        • <strong>1 Driver Node (Head Chef):</strong> Reads your Python script, plans the smartest execution strategy, and hands out assignments.<br/>
        • <strong>N Executor Nodes (Sous-Chefs):</strong> Separate cloud computers. Spark slices your 60 GB file into <strong>480 chunks ("Partitions")</strong> of ~128 MB each so 20 machines process them in parallel!</p>
      </div>

      <div class="section-block">
        <div class="section-title">🦥 Concept #1: Lazy Evaluation (Transformations vs. Actions)</div>
        <div class="card">
          <p style="margin-bottom:10px;">Beginners get surprised when <code>df = spark.read.parquet(...)</code> finishes in 0.01 seconds! That's because Spark is <strong>Lazy</strong>:</p>
          <div class="grid-2">
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;">
              <strong style="color:var(--brand)">Transformations (Writing the Recipe — Instant!)</strong>
              <p style="margin-top:6px;"><code>.select()</code>, <code>.filter()</code>, <code>.withColumn()</code>, <code>.join()</code><br/>Spark does ZERO data processing yet—it builds a logical plan so its optimizer (Catalyst) can push filters down to the very beginning!</p>
            </div>
            <div style="padding:12px;background:var(--bg-elev);border-radius:10px;">
              <strong style="color:var(--emerald)">Actions (Cooking the Meal — Triggers Cluster!)</strong>
              <p style="margin-top:6px;"><code>.count()</code>, <code>.show()</code>, <code>.collect()</code>, <code>.write.parquet()</code><br/>Only when you call an Action does Spark actually read files and run tasks across Executors. <em>Never call <code>.collect()</code> on huge tables—it pulls billions of rows back onto the single Driver's RAM!</em></p>
            </div>
          </div>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">🔥 Concept #2: Shuffle Join vs. Broadcast Join &amp; The "199/200 Stuck Task" Skew Question</div>
        <div class="warn-box">
          <strong>🚨 #1 Most Common PySpark Interview Question at Consulting Firms:</strong><br/>
          <em>"Your Spark job has 200 tasks. 199 finish in 30 seconds, and the last 1 task hangs for 45 minutes or crashes with OutOfMemory. What happened, and how do you fix it?"</em>
        </div>
        <div class="card">
          <p style="margin-bottom:10px;"><strong>What happened (Data Skew):</strong> When joining two big tables on <code>client_id</code>, Spark hashes <code>client_id</code> over the network ("Shuffle") so all rows for <code>CLI-1005</code> land on the exact same Executor. If Walmart/Tesco has 50 million claims while other clients have 500, <strong>Executor #7 drowns</strong> while Executors #1–#19 go to sleep!</p>
          <p style="margin-bottom:8px;"><strong>Your 3-Step Senior Fix:</strong></p>
          <ol>
            <li><strong>Broadcast Join (Best if one table is &lt; 50 MB):</strong> Use <code>F.broadcast(small_df)</code>! Spark copies the small lookup table (like FX currency rates or active policies) into every Executor's RAM—<strong>zero network shuffle!</strong></li>
            <li><strong>Enable Spark 3+ AQE (Adaptive Query Execution):</strong> Set <code>spark.sql.adaptive.enabled = true</code> and <code>spark.sql.adaptive.skewJoin.enabled = true</code>—Spark detects fat partitions at runtime and splits them automatically.</li>
            <li><strong>Key Salting (For massive skewed fact-to-fact joins):</strong> Append a random suffix <code>1..10</code> to the skewed key (<code>CLI-1005_1</code> .. <code>CLI-1005_10</code>) to spread its work across 10 Executors.</li>
          </ol>
        </div>
      </div>

      <div class="section-block">
        <div class="section-title">💻 Annotated Walkthrough of Your Repo's PySpark Pipeline</div>
        <div class="code-wrap">
          <div class="code-header"><span>src/pipelines/pyspark_medallion_job.py (Core Highlights)</span><button class="copy-btn" onclick="copyCode(this)">Copy</button></div>
          <pre class="code-body">from pyspark.sql import Window, functions as F, types as T

# 1. Explicit Schema (NEVER use inferSchema=True in production—it scans the whole file twice & guesses wrong!)
CLAIM_SCHEMA = T.StructType([
    T.StructField("event_id", T.StringType(), False),
    T.StructField("claim_id", T.StringType(), False),
    T.StructField("policy_id", T.StringType(), False),
    T.StructField("event_timestamp", T.TimestampType(), True),
    T.StructField("loss_details", T.StructType([
        T.StructField("paid_amount", T.DoubleType(), True),
        T.StructField("case_reserve", T.DoubleType(), True),
        T.StructField("currency", T.StringType(), True),
    ]), True),
])

# 2. Flatten nested JSON fields using dot notation ("loss_details.paid_amount")
claims_flat = claims_bronze.select(
    "claim_id", "policy_id", "event_timestamp",
    F.col("loss_details.paid_amount").alias("paid_amount"),
    F.col("loss_details.case_reserve").alias("case_reserve"),
    F.col("loss_details.currency").alias("currency"),
)

# 3. Broadcast Join small FX table + Window Deduplication (Latest event_timestamp wins!)
claim_win = Window.partitionBy("claim_id").orderBy(F.col("event_timestamp").desc())

claims_silver = (
    claims_flat.filter(F.col("paid_amount") >= 0)
    .join(F.broadcast(fx_df), on="currency", how="inner")
    .withColumn("rn", F.row_number().over(claim_win))
    .filter(F.col("rn") == 1)
    .drop("rn")
)</pre>
        </div>
      </div>
    `
  }
];
