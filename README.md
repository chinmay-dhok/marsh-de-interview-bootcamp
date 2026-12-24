# DataSkills — Commercial Risk & Claims Medallion Platform

[![Marsh Risk Medallion CI](https://github.com/chinmay-dhok/marsh-de-interview-bootcamp/actions/workflows/ci.yml/badge.svg)](https://github.com/chinmay-dhok/marsh-de-interview-bootcamp/actions/workflows/ci.yml)
[![Live Learning Academy](https://img.shields.io/badge/Live_Academy-bootcamp.chinmaydhok.com-0b57d0?style=flat&logo=cloudflare&logoColor=white)](https://bootcamp.chinmaydhok.com/)
[![Part of CyberSkills](https://img.shields.io/badge/CyberSkills-learning.chinmaydhok.com-146c2e?style=flat)](https://learning.chinmaydhok.com/)

> **[Open the Live Interactive Academy → `bootcamp.chinmaydhok.com`](https://bootcamp.chinmaydhok.com/)** · Companion Data Engineering track inside [CyberSkills Academy](https://learning.chinmaydhok.com/)

An end-to-end **Commercial Insurance Data Engineering, Actuarial Risk Modelling & FastAPI Serving** project + **10-Module Interactive Web Academy** built on the unified Google Skills / CyberSkills Material 3 design system.

---

## Live Interactive Academy (Cloudflare Pages)

This repository ships with a full **10-Module Zero-Jargon Interactive Web Academy** inside [`docs/`](./docs/index.html) published via Cloudflare Pages at [`bootcamp.chinmaydhok.com`](https://bootcamp.chinmaydhok.com/):

- **Module 00:** From Data Analyst (Excel / Power BI) → Data Engineer
- **Module 01:** *"What is an API?"* — Restaurant Waiter Analogy + **Live In-Browser HTTP/JSON Request Simulator** + Annotated FastAPI Walkthrough
- **Module 02:** **Postman Step-by-Step + Free Google & Public APIs Lab** — 1-click downloadable **13-Request Postman Collection**, zero-key live FX/Weather/Google Books/Google Discovery APIs, and **BigQuery SQL over HTTP**
- **Module 03:** Commercial Insurance & Risk Math — **Interactive Deductible, Limit, Loss Ratio & Bühlmann Credibility Slider Simulator**
- **Module 04:** Medallion Architecture (Bronze → Silver → Gold) + **Interactive 4-Bug Before/After Record Inspector**
- **Module 05:** PySpark From Scratch — Partitions, Lazy Evaluation, Broadcast Joins & Solving Data Skew
- **Module 06:** 6 Production SQL Queries (`QUALIFY`, SCD Type 2 `LEAD()`, Point-in-Time As-Of Join, Rolling 3-Yr Loss Ratio, Sector Z-Score, IBNR Cohort Triangle)
- **Module 07:** Cloud Rosetta Stone (**GCP Hands-On ↔ Databricks Equivalents**), Docker & CI/CD Demystified
- **Module 08:** Copy-Paste Terminal Labs, Least-Privilege GCP IAM Setup, **14 Automated `pytest` Cases**, & **5 Break-and-Fix Missions**
- **Module 09:** Self-Paced Sprint Checklist + **Scenario Interview Flashcards**
- **Interactive Extras:** **7 Module Self-Check Quizzes (`+50 XP`)**, live XP counter, searchable 15-term **Zero-Jargon Glossary**, and unified **Light / Dark segmented toggle**.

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
│   ├── ci.yml                      # Automated pipeline + 14 pytest checks on every push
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
