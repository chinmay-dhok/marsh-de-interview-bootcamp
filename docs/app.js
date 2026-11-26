const ALL_MODULES = [...(window.MODULES_PART_1 || []), ...(window.MODULES_PART_2 || [])];
let currentIdx = 0;

const API_SCENARIOS = {
  health: {
    method: "GET",
    req: "GET https://marsh-risk-api.run.app/health\nAccept: application/json",
    status: "200 OK",
    ok: true,
    dbHit: true,
    resp: JSON.stringify({
      status: "healthy",
      service: "marsh-risk-consulting-api",
      gold_clients_loaded: 6,
      quarantined_claims_isolated: 2
    }, null, 2)
  },
  profile_ok: {
    method: "GET",
    req: "GET https://marsh-risk-api.run.app/api/v1/clients/CLI-1005/risk-profile\nAccept: application/json",
    status: "200 OK",
    ok: true,
    dbHit: true,
    resp: JSON.stringify({
      client_id: "CLI-1005",
      client_name: "Midland Retail Group",
      industry_sector: "Commercial Property",
      earned_premium_gbp: 804395.60,
      total_insured_loss_gbp: 1110000.00,
      loss_ratio_pct: 137.99,
      credibility_factor_z: 0.625,
      credibility_weighted_loss_ratio_pct: 110.62,
      composite_risk_score: 78.8,
      risk_tier: "CRITICAL_TAIL_RISK",
      recommended_premium_adjustment_pct: 18.2,
      consulting_advisory: "Loss ratio exceeds technical breakeven. Recommend increasing self-insured deductible prior to renewal."
    }, null, 2)
  },
  profile_404: {
    method: "GET",
    req: "GET https://marsh-risk-api.run.app/api/v1/clients/CLI-9999/risk-profile\nAccept: application/json",
    status: "404 Not Found",
    ok: false,
    dbHit: true,
    resp: JSON.stringify({
      detail: "Client 'CLI-9999' not found in Gold risk mart."
    }, null, 2)
  },
  sim_ok: {
    method: "POST",
    req: "POST https://marsh-risk-api.run.app/api/v1/simulate-deductible\nContent-Type: application/json\n\n{\n  \"client_id\": \"CLI-1001\",\n  \"proposed_deductible_gbp\": 50000.0\n}",
    status: "200 OK",
    ok: true,
    dbHit: true,
    resp: JSON.stringify({
      client_id: "CLI-1001",
      policy_id: "POL-2026-001",
      claim_sample_size: 2,
      simulation: {
        current_deductible_gbp: 25000.0,
        proposed_deductible_gbp: 50000.0,
        current_insured_loss_gbp: 190000.0,
        proposed_insured_loss_gbp: 165000.0,
        additional_client_retained_loss_gbp: 25000.0,
        estimated_annual_premium_savings_gbp: 49736.84,
        net_client_benefit_gbp: 24736.84
      }
    }, null, 2)
  },
  sim_422: {
    method: "POST",
    req: "POST https://marsh-risk-api.run.app/api/v1/simulate-deductible\nContent-Type: application/json\n\n{\n  \"client_id\": \"CLI-1001\",\n  \"proposed_deductible_gbp\": 99000000.0\n}",
    status: "422 Unprocessable Entity",
    ok: false,
    dbHit: false,
    resp: JSON.stringify({
      detail: "Proposed deductible (£99,000,000) must be strictly less than policy limit (£6,000,000)."
    }, null, 2)
  }
};

const PLANTED_BUGS = [
  {
    title: "Bug #1: Exact Duplicate Broker CSV Upload (POL-2026-001)",
    why: "Brokers often upload Monday's CSV again on Tuesday. Without deduplication, Severn Logistics' £480,000 premium gets counted twice (£960,000)!",
    before: "policy_id    | endorsement_version | written_premium | updated_at\n-------------|---------------------|-----------------|---------------------\nPOL-2026-001 | 1                   | 480,000 GBP     | 2026-01-01T09:00:00Z\nPOL-2026-001 | 1                   | 480,000 GBP     | 2026-01-01T09:00:00Z  <-- Exact Duplicate!",
    after: "-- Silver Layer runs SELECT DISTINCT / dropDuplicates() -> Clean single v1 record retained!"
  },
  {
    title: "Bug #2: Out-of-Order / Late Claim Reserve Update (CLM-5001)",
    why: "In February, adjuster estimated £45k paid + £120k reserve (£165k). In May, medical/repair bills rose to £135k paid + £80k reserve (£215k). Summing both rows would fake £380k in losses!",
    before: "event_id | claim_id | event_timestamp      | paid_amount | case_reserve\n---------|----------|----------------------|-------------|-------------\nEVT-9001 | CLM-5001 | 2026-02-16T10:00:00Z |   45,000.00 |   120,000.00\nEVT-9002 | CLM-5001 | 2026-05-20T16:30:00Z |  135,000.00 |    80,000.00",
    after: "-- ROW_NUMBER() OVER (PARTITION BY claim_id ORDER BY event_timestamp DESC) = 1\nclaim_id | latest_event_id | gross_incurred_gbp | deductible_gbp | insured_loss_gbp\n---------|-----------------|--------------------|----------------|-----------------\nCLM-5001 | EVT-9002        |         215,000.00 |      25,000.00 |       190,000.00"
  },
  {
    title: "Bug #3: Corrupt Negative Claim (-£45k) & Unmatched Orphan Policy",
    why: "Silently filtering WHERE paid >= 0 hides broken EDI feeds from Finance. Routing them to silver.quarantine_claims protects Gold AND creates an audit queue!",
    before: "claim_id | policy_id        | paid_amount | issue\n---------|------------------|-------------|------------------------------\nCLM-5008 | POL-2026-005     |  -45,000.00 | Corrupt negative EDI reversal\nCLM-5009 | POL-9999-UNKNOWN |   75,000.00 | Policy ID missing in master",
    after: "-- Routed to silver.quarantine_claims (0 rows lost, 0 Gold pollution!)\nclaim_id | quarantine_reason\n---------|--------------------------\nCLM-5008 | NEGATIVE_FINANCIAL_AMOUNT\nCLM-5009 | ORPHAN_POLICY_ID"
  },
  {
    title: "Bug #4: Mid-Year Policy Endorsement (SCD Type 2 History)",
    why: "Severn Logistics added more trucks on June 1, raising premium £480k -> £540k and limit £5M -> £6M. SCD Type 2 keeps BOTH versions with valid_from and valid_to dates!",
    before: "policy_id    | version | limit     | updated_at\n-------------|---------|-----------|---------------------\nPOL-2026-001 | 1       | 5,000,000 | 2026-01-01T09:00:00Z\nPOL-2026-001 | 2       | 6,000,000 | 2026-06-01T14:30:00Z",
    after: "policy_id    | ver | limit     | valid_from           | valid_to             | is_current\n-------------|-----|-----------|----------------------|----------------------|-----------\nPOL-2026-001 | 1   | 5,000,000 | 2026-01-01T09:00:00Z | 2026-06-01T14:30:00Z | FALSE\nPOL-2026-001 | 2   | 6,000,000 | 2026-06-01T14:30:00Z | NULL                 | TRUE"
  }
];

function getReadModules() {
  try { return JSON.parse(localStorage.getItem("marsh_academy_read_v2") || "[]"); }
  catch { return []; }
}

function markCurrentRead() {
  const read = new Set(getReadModules());
  const mod = ALL_MODULES[currentIdx];
  if (read.has(mod.id)) read.delete(mod.id);
  else read.add(mod.id);
  localStorage.setItem("marsh_academy_read_v2", JSON.stringify([...read]));
  renderSidebar();
  renderModule(currentIdx, false);
}

function renderSidebar() {
  const nav = document.getElementById("sidebar-nav");
  const read = new Set(getReadModules());
  let lastGroup = "";
  let html = "";

  ALL_MODULES.forEach((m, idx) => {
    if (m.group !== lastGroup) {
      lastGroup = m.group;
      html += `<div class="nav-section-label">${m.group}</div>`;
    }
    const isAct = idx === currentIdx ? "active" : "";
    const isDone = read.has(m.id) ? "completed" : "";
    const badgeTxt = read.has(m.id) ? "✓" : m.num;
    html += `
      <button class="nav-item ${isAct} ${isDone}" onclick="goModule(${idx})">
        <span class="nav-num">${badgeTxt}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${m.title}</span>
      </button>
    `;
  });
  nav.innerHTML = html;

  const pct = Math.round((read.size / ALL_MODULES.length) * 100);
  document.getElementById("overall-progress-fill").style.width = pct + "%";
  document.getElementById("overall-progress-txt").textContent = `${read.size}/${ALL_MODULES.length} Modules (${pct}%)`;
}

function goModule(idx) {
  currentIdx = idx;
  renderSidebar();
  renderModule(idx, true);
  closeMobileSidebar();
}

function renderModule(idx, scrollTop = true) {
  const m = ALL_MODULES[idx];
  const read = new Set(getReadModules());
  const isDone = read.has(m.id);

  const prevBtn = idx > 0
    ? `<button class="action-btn" onclick="goModule(${idx - 1})">← ${ALL_MODULES[idx - 1].num}: Previous</button>`
    : `<span></span>`;

  const nextBtn = idx < ALL_MODULES.length - 1
    ? `<button class="action-btn primary" onclick="autoCompleteAndNext(${idx})">Mark Complete & Next: ${ALL_MODULES[idx + 1].title.slice(0, 26)}… →</button>`
    : `<button class="action-btn primary" onclick="markCurrentRead()">🎉 ${isDone ? "Completed!" : "Finish Bootcamp!"}</button>`;

  document.getElementById("module-container").innerHTML = `
    <div class="module-hero">
      <div class="module-kicker">Module ${m.num} • ${m.group}</div>
      <h2>${m.title}</h2>
      <p>${m.summary}</p>
      <div class="meta-pills">
        <span class="meta-pill">⏱ ${m.duration}</span>
        <button class="meta-pill" style="cursor:pointer;border-color:${isDone ? 'var(--emerald)' : 'var(--border)'};color:${isDone ? 'var(--emerald)' : 'var(--text-secondary)'}" onclick="markCurrentRead()">
          ${isDone ? "✓ Completed (Click to undo)" : "○ Mark Module Complete"}
        </button>
      </div>
    </div>
    ${m.html}
    <div class="module-nav-footer">
      ${prevBtn}
      ${nextBtn}
    </div>
  `;

  if (m.id === "m1-api-zero-to-hero") onEndpointSelect();
  if (m.id === "m2-marsh-insurance-domain") calcDomainSim();
  if (m.id === "m3-medallion-architecture") showBug(0, document.querySelector(".flow-step"));
  if (m.id === "m8-weekend-plan-and-qa") restoreChecklist();

  if (scrollTop) window.scrollTo({ top: 0, behavior: "smooth" });
}

function autoCompleteAndNext(idx) {
  const read = new Set(getReadModules());
  read.add(ALL_MODULES[idx].id);
  localStorage.setItem("marsh_academy_read_v2", JSON.stringify([...read]));
  goModule(idx + 1);
}

// Interactive API Playground
function onEndpointSelect() {
  const sel = document.getElementById("sim-endpoint");
  if (!sel) return;
  const sc = API_SCENARIOS[sel.value];
  document.getElementById("req-method-label").textContent = sc.method;
  document.getElementById("api-req-body").textContent = sc.req;
  for (let i = 1; i <= 4; i++) {
    const h = document.getElementById("hop-" + i);
    if (h) h.className = "hop-box";
  }
}

function fireSimulatedApi() {
  const key = document.getElementById("sim-endpoint").value;
  const sc = API_SCENARIOS[key];
  const pill = document.getElementById("api-status-pill");
  const out = document.getElementById("api-resp-body");

  for (let i = 1; i <= 4; i++) document.getElementById("hop-" + i).className = "hop-box";
  out.textContent = "⏳ Sending HTTP Request over network...";
  pill.textContent = "In Flight...";
  pill.className = "badge badge-gold";

  setTimeout(() => { document.getElementById("hop-1").classList.add("lit"); }, 100);
  setTimeout(() => {
    document.getElementById("hop-2").classList.add(!sc.ok && !sc.dbHit ? "lit-err" : "lit");
  }, 300);
  setTimeout(() => {
    if (sc.dbHit) {
      document.getElementById("hop-3").classList.add(sc.ok ? "lit" : "lit-err");
    }
  }, 520);
  setTimeout(() => {
    document.getElementById("hop-4").classList.add(sc.ok ? "lit" : "lit-err");
    pill.textContent = "HTTP " + sc.status;
    pill.className = sc.ok ? "badge badge-get" : "badge badge-rose";
    out.textContent = sc.resp;
  }, 750);
}

// Domain Simulator
function calcDomainSim() {
  const elClaim = document.getElementById("s-claim");
  if (!elClaim) return;
  const gross = +elClaim.value;
  const ded = +document.getElementById("s-ded").value;
  const lim = +document.getElementById("s-lim").value;
  const prem = +document.getElementById("s-prem").value;
  const n = +document.getElementById("s-n").value;

  const fmt = v => "£" + Math.round(v).toLocaleString("en-GB");
  document.getElementById("d-claim").textContent = fmt(gross);
  document.getElementById("d-ded").textContent = fmt(ded);
  document.getElementById("d-lim").textContent = fmt(lim);
  document.getElementById("d-prem").textContent = fmt(prem);
  document.getElementById("d-n").textContent = `${n} ${n === 1 ? "claim" : "claims"}`;

  const aboveDed = Math.max(gross - ded, 0);
  const insured = Math.min(aboveDed, lim);
  const excess = Math.max(aboveDed - lim, 0);
  const dedUsed = Math.min(gross, ded);
  const retained = dedUsed + excess;

  const pDed = (dedUsed / gross) * 100;
  const pIns = (insured / gross) * 100;
  const pExc = (excess / gross) * 100;

  document.getElementById("bar-ded").style.width = pDed + "%";
  document.getElementById("bar-ded").textContent = pDed > 10 ? "Deductible" : "";
  document.getElementById("bar-ins").style.width = pIns + "%";
  document.getElementById("bar-ins").textContent = pIns > 12 ? "Insurer Pays" : "";
  document.getElementById("bar-exc").style.width = pExc + "%";
  document.getElementById("bar-exc").textContent = pExc > 12 ? "Excess" : "";

  const lr = prem > 0 ? insured / prem : 0;
  const z = n / (n + 12);
  const blr = z * lr + (1 - z) * 0.65;

  document.getElementById("v-ins").textContent = fmt(insured);
  document.getElementById("v-ret").textContent = fmt(retained);
  const lrNode = document.getElementById("v-lr");
  lrNode.textContent = (lr * 100).toFixed(1) + "%";
  lrNode.style.color = lr > 0.8 ? "var(--rose)" : (lr > 0.6 ? "var(--amber)" : "var(--emerald)");
  document.getElementById("v-blr").textContent = (blr * 100).toFixed(1) + "%";
}

// Bug Inspector
function showBug(idx, el) {
  document.querySelectorAll(".flow-step").forEach(s => s.classList.remove("active"));
  if (el) el.classList.add("active");
  const b = PLANTED_BUGS[idx];
  const viewer = document.getElementById("bug-viewer");
  if (!viewer) return;
  viewer.innerHTML = `
    <h3>${b.title}</h3>
    <p style="margin-bottom:12px;">${b.why}</p>
    <div class="grid-2">
      <div class="code-wrap" style="margin:0;">
        <div class="code-header"><span style="color:#fb7185">BEFORE (Raw Messy Bronze)</span></div>
        <pre class="code-body">${b.before}</pre>
      </div>
      <div class="code-wrap" style="margin:0;">
        <div class="code-header"><span style="color:#34d399">AFTER (Engineered Silver Output)</span></div>
        <pre class="code-body">${b.after}</pre>
      </div>
    </div>
  `;
}

// Accordions & Copy
function toggleAcc(btn) {
  btn.parentElement.classList.toggle("open");
}

function copyCode(btn) {
  const pre = btn.closest(".code-wrap").querySelector("pre");
  navigator.clipboard.writeText(pre.innerText).then(() => {
    const orig = btn.textContent;
    btn.textContent = "✓ Copied!";
    setTimeout(() => { btn.textContent = orig; }, 1400);
  });
}

// Sprint Checklist Persistence
function syncChecklist() {
  const boxes = [...document.querySelectorAll(".sprint-cb")];
  localStorage.setItem("marsh_sprint_cb_v2", JSON.stringify(boxes.map(b => b.checked)));
  boxes.forEach(b => b.closest(".check-row").classList.toggle("checked", b.checked));
}

function restoreChecklist() {
  try {
    const saved = JSON.parse(localStorage.getItem("marsh_sprint_cb_v2") || "[]");
    document.querySelectorAll(".sprint-cb").forEach((b, i) => {
      b.checked = !!saved[i];
      b.closest(".check-row").classList.toggle("checked", b.checked);
    });
  } catch {}
}

// Glossary Modal
function openGlossary() {
  document.getElementById("glossary-modal").classList.add("open");
  filterGlossary("");
}

function closeGlossary() {
  document.getElementById("glossary-modal").classList.remove("open");
}

function filterGlossary(q) {
  const query = q.toLowerCase().trim();
  const items = (window.GLOSSARY_TERMS || []).filter(
    t => t.term.toLowerCase().includes(query) || t.analogy.toLowerCase().includes(query) || t.def.toLowerCase().includes(query)
  );
  document.getElementById("glossary-list").innerHTML = items.map(t => `
    <div style="padding:12px 0;border-bottom:1px solid var(--border);">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-bottom:4px;">
        <strong style="font-size:14.5px;color:var(--brand)">${t.term}</strong>
        <span class="badge badge-gold">Analogy: ${t.analogy}</span>
      </div>
      <p style="font-size:13.5px;color:var(--text-secondary);">${t.def}</p>
    </div>
  `).join("");
}

// Theme
function toggleTheme() {
  const root = document.documentElement;
  const next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
  root.setAttribute("data-theme", next);
  localStorage.setItem("marsh_theme", next);
}

function toggleMobileSidebar() {
  const sb = document.getElementById("sidebar");
  const bd = document.getElementById("sidebar-backdrop");
  const isOpen = sb.classList.toggle("mobile-open");
  if (bd) bd.classList.toggle("open", isOpen);
}

function closeMobileSidebar() {
  const sb = document.getElementById("sidebar");
  const bd = document.getElementById("sidebar-backdrop");
  if (sb) sb.classList.remove("mobile-open");
  if (bd) bd.classList.remove("open");
}

document.addEventListener("DOMContentLoaded", () => {
  const savedTheme = localStorage.getItem("marsh_theme");
  if (savedTheme) document.documentElement.setAttribute("data-theme", savedTheme);
  renderSidebar();
  renderModule(0, false);
});
