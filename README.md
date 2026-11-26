# Marsh Commercial Risk & Claims Medallion Platform 🛡️📊

[![Marsh Risk Medallion CI](https://github.com/chinmay-dhok/marsh-de-interview-bootcamp/actions/workflows/ci.yml/badge.svg)](https://github.com/chinmay-dhok/marsh-de-interview-bootcamp/actions/workflows/ci.yml)
[![Live Learning Academy](https://img.shields.io/badge/Live_Academy-GitHub_Pages-0284c7?style=flat&logo=github)](https://chinmay-dhok.github.io/marsh-de-interview-bootcamp/)

> **📱 [Click Here to Open the Live Interactive Visual Learning Academy → `chinmay-dhok.github.io/marsh-de-interview-bootcamp`](https://chinmay-dhok.github.io/marsh-de-interview-bootcamp/)**
> *(Works smoothly on Mobile, Tablet & Desktop!)*

An end-to-end **Commercial Insurance Data Engineering, Actuarial Risk Modelling & FastAPI Serving** bootcamp repository + **Interactive GitHub Pages Visual Academy**, crafted for transitioning from **Data Analytics → Data Engineering** at **Marsh (Risk Consulting)**.

---

## 🌐 Live Visual Learning Academy (GitHub Pages Ready!)

This repository ships with a full **10-Module Zero-Jargon Interactive Web Academy** inside [`docs/`](./docs/index.html) deployed automatically via [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml):

- **Module 00:** From Data Analyst (Excel / Power BI) → Marsh Data Engineer
- **Module 01:** *"What is an API?"* — Restaurant Waiter Analogy + **Live In-Browser HTTP/JSON Request Simulator** + Annotated FastAPI Walkthrough
- **Module 02:** **Postman Step-by-Step + Free Google & Public APIs Lab** — 1-click downloadable **13-Request Postman Collection**, zero-key live FX/Weather/Google Books/Google Discovery APIs, and running **BigQuery SQL over HTTP** directly from Postman!
- **Module 03:** Commercial Insurance & Risk Math — **Interactive Deductible, Limit, Loss Ratio & Bühlmann Credibility Slider Simulator**
- **Module 04:** Medallion Architecture (Bronze → Silver → Gold) + **Interactive 4-Bug Before/After Record Inspector**
- **Module 05:** PySpark From Scratch — Partitions, Lazy Evaluation, Broadcast Joins & Solving the *"199/200 Stuck Task"* Data Skew Question
- **Module 06:** 6 Production SQL Queries (`QUALIFY`, SCD Type 2 `LEAD()`, Point-in-Time As-Of Join, Rolling 3-Yr Loss Ratio, Sector Z-Score, IBNR Cohort Triangle)
- **Module 07:** Cloud Rosetta Stone (**GCP Hands-On ↔ Databricks Interview Equivalents**), Docker & CI/CD Demystified
- **Module 08:** Copy-Paste Terminal Labs, **GCP `Learning and Development` (`thermal-land-515913-t2`) Least-Privilege IAM Setup**, **14 Automated `pytest` Cases**, & **5 Break-and-Fix Missions**
- **Module 09:** Saturday–Sunday 1:00 PM Interactive Checklist + **8 Junior-vs-Senior Marsh Interview Flashcards**
- **Built-in Dictionary:** Searchable 15-term **Zero-Jargon Glossary** + Mobile-first Dark/Light theme toggle.

### How to Enable GitHub Pages (Takes 15 Seconds After Pushing)
1. Go to your GitHub Repository → **Settings** → **Pages** (left sidebar).
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Your live website goes online automatically at `https://<your-username>.github.io/<repo-name>/`!

---

## 🏗️ System Architecture

```mermaid
flowchart TD
  subgraph Sources["1. Messy Insurance Feeds"]
    P["policies_raw.csv<br/>(Duplicates, FX, Endorsements)"]
    C["claims_events_raw.jsonl<br/>(Nested JSON, Late Updates, Corrupt Rows)"]
    S["client_risk_signals.csv<br/>(Flood, Fire, Cyber Telemetry)"]
  end

  subgraph Medallion["2. Medallion Lakehouse (GCS + PySpark / DuckDB)"]
    B["🥉 BRONZE: Immutable Raw + SHA256 Audit"]
    SV["🥈 SILVER: Window Dedup, SCD2, FX→GBP, Cap Math"]
    Q["🚨 QUARANTINE: Dead-Letter Table (Bad Claims)"]
    G["🥇 GOLD: Earned Premium, Loss Ratio & Credibility Z"]
  end

  subgraph Serving["3. Analytics & Platform API"]
    BQ["BigQuery SQL Mart (Rolling LR, As-Of Joins)"]
    API["FastAPI on Cloud Run (/risk-profile & /simulate)"]
  end

  P & C & S --> B
  B --> SV
  B -. "Invalid Rows" .-> Q
  SV --> G
  G --> BQ & API
```

---

## ⚡ 60-Second Local Quickstart

```bash
# 1. Create isolated Python virtual environment & install dependencies
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# 2. Generate messy commercial insurance feeds & build Bronze -> Silver -> Gold
.venv/bin/python -m src.pipelines.medallion_core

# 3. Run all 12 Data Quality, Actuarial & API Test Cases
.venv/bin/pytest -v

# 4. Launch the Risk Consulting REST API locally
.venv/bin/uvicorn src.api.main:app --reload
# Open http://127.0.0.1:8000/docs to test endpoints interactively in Swagger UI!
```

---

## 📂 Complete Repository Structure

```text
marsh-de-interview-bootcamp/
├── .github/workflows/
│   ├── ci.yml                      # Automated pipeline + 12 pytest checks on every push
│   └── deploy-pages.yml            # Auto-deploys docs/ Interactive Academy to GitHub Pages
├── docs/                           # Interactive Visual Learning Academy (GitHub Pages site)
│   ├── index.html                  # App shell, progress tracker, theme toggle & glossary modal
│   ├── styles.css                  # Responsive dark/light modern SaaS UI styling
│   ├── curriculum-part1.js         # Modules 00–04 + 15-term Zero-Jargon Glossary
│   ├── curriculum-part2.js         # Modules 05–08 (SQL, Databricks map, Labs, Flashcards)
│   └── app.js                      # Live API simulator, Insurance calculator & Bug inspector
├── data/
│   ├── generator/generate_marsh_data.py
│   └── raw/                        # Pre-generated sample CSV & JSONL feeds
├── src/
│   ├── pipelines/medallion_core.py # Fast local DuckDB/SQL Bronze->Silver->Gold engine
│   ├── pipelines/pyspark_medallion_job.py # Distributed PySpark job for Dataproc / Databricks
│   ├── models/risk_scorer.py       # Deductible layer math & Bühlmann credibility model
│   └── api/main.py                 # FastAPI microservice + Pydantic guardrails
├── sql/gold_complex_queries.sql    # 6 interview-grade BigQuery / Spark SQL queries
├── labs/HANDS_ON_EXERCISES.md      # 5 progressive hands-on Break & Fix missions
├── tests/test_pipeline_and_api.py  # 12 automated pytest Data Quality & API tests
├── scripts/
│   ├── gcp_setup.sh                # Serverless GCP Mumbai deployment (< ₹30 total cost)
│   └── gcp_cleanup.sh              # One-command post-interview teardown
├── Dockerfile                      # Cloud Run container definition
├── pyproject.toml                  # Pytest configuration
└── requirements.txt                # Python dependencies
```
