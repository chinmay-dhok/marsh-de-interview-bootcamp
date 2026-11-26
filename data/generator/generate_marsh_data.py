"""
Synthetic Messy Data Generator for Marsh Commercial Insurance & Risk Consulting.

Generates 3 realistic raw source feeds with INTENTIONAL real-world data engineering bugs:
1. data/raw/policies_raw.csv        -> Duplicate broker uploads, mixed currencies (GBP/USD/EUR), mid-term endorsements
2. data/raw/claims_events_raw.jsonl -> Nested JSON, late-arriving claim updates, negative corrupt amounts, orphan policy_id
3. data/raw/client_risk_signals.csv -> External catastrophe/audit risk scores (flood zone, fire safety, cyber maturity)
"""

from __future__ import annotations

import csv
import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = BASE_DIR / "data" / "raw"


def generate_all(seed: int = 42, output_dir: Path = RAW_DIR) -> dict[str, Path]:
    random.seed(seed)
    output_dir.mkdir(parents=True, exist_ok=True)

    clients = [
        ("CLI-1001", "Severn Logistics PLC", "Transportation & Fleet", "UK-Midlands", 420_000_000),
        ("CLI-1002", "Thames Precision Manufacturing", "Industrial Manufacturing", "UK-SouthEast", 185_000_000),
        ("CLI-1003", "Caledonia Cold Storage Ltd", "Food & Cold Chain", "UK-Scotland", 95_000_000),
        ("CLI-1004", "Apex FinTech Cloud Services", "Technology & Cyber", "UK-London", 310_000_000),
        ("CLI-1005", "Midland Retail Group", "Commercial Property", "UK-North", 640_000_000),
        ("CLI-1006", "Bristol Marine Cargo Co", "Marine & Cargo", "UK-SouthWest", 150_000_000),
    ]

    # 1. Generate client_risk_signals.csv
    signals_path = output_dir / "client_risk_signals.csv"
    with signals_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "client_id", "client_name", "industry_sector", "region",
            "annual_revenue_gbp", "flood_risk_index", "fire_safety_score",
            "cyber_hygiene_score", "prior_3yr_claim_count", "last_audit_date"
        ])
        signal_rows = [
            ("CLI-1001", "Severn Logistics PLC", "Transportation & Fleet", "UK-Midlands", 420000000, 0.45, 78, 72, 14, "2026-06-15"),
            ("CLI-1002", "Thames Precision Manufacturing", "Industrial Manufacturing", "UK-SouthEast", 185000000, 0.72, 61, 68, 9, "2026-04-10"),
            ("CLI-1003", "Caledonia Cold Storage Ltd", "Food & Cold Chain", "UK-Scotland", 95000000, 0.30, 84, 75, 4, "2026-08-22"),
            ("CLI-1004", "Apex FinTech Cloud Services", "Technology & Cyber", "UK-London", 310000000, 0.20, 92, 54, 6, "2026-09-01"),
            ("CLI-1005", "Midland Retail Group", "Commercial Property", "UK-North", 640000000, 0.81, 58, 70, 19, "2026-03-18"),
            ("CLI-1006", "Bristol Marine Cargo Co", "Marine & Cargo", "UK-SouthWest", 150000000, 0.88, 74, 65, 11, "2026-07-09"),
        ]
        writer.writerows(signal_rows)

    # 2. Generate policies_raw.csv (includes mid-term endorsement + exact duplicate broker row + mixed currencies)
    policies_path = output_dir / "policies_raw.csv"
    policies = [
        # policy_id, client_id, line_of_business, effective_date, expiry_date, written_premium, currency, deductible, policy_limit, endorsement_version, updated_at
        ("POL-2026-001", "CLI-1001", "Commercial Fleet", "2026-01-01", "2026-12-31", 480000, "GBP", 25000, 5000000, 1, "2026-01-01T09:00:00Z"),
        # Exact duplicate broker upload (Bug #1: Duplicate ingestion)
        ("POL-2026-001", "CLI-1001", "Commercial Fleet", "2026-01-01", "2026-12-31", 480000, "GBP", 25000, 5000000, 1, "2026-01-01T09:00:00Z"),
        # Mid-term endorsement increasing fleet coverage in June (SCD2 / latest version = 2)
        ("POL-2026-001", "CLI-1001", "Commercial Fleet", "2026-01-01", "2026-12-31", 540000, "GBP", 25000, 6000000, 2, "2026-06-01T14:30:00Z"),
        ("POL-2026-002", "CLI-1002", "Property & Casualty", "2026-01-01", "2026-12-31", 650000, "USD", 50000, 10000000, 1, "2026-01-02T10:15:00Z"),
        ("POL-2026-003", "CLI-1003", "Property & Spoilage", "2026-03-01", "2027-02-28", 210000, "GBP", 15000, 3000000, 1, "2026-03-01T08:00:00Z"),
        ("POL-2026-004", "CLI-1004", "Cyber Liability", "2026-01-01", "2026-12-31", 420000, "EUR", 30000, 4000000, 1, "2026-01-05T11:20:00Z"),
        ("POL-2026-005", "CLI-1005", "Commercial Property", "2026-01-01", "2026-12-31", 890000, "GBP", 50000, 15000000, 1, "2026-01-01T08:45:00Z"),
        ("POL-2026-006", "CLI-1006", "Marine Hull & Cargo", "2026-02-01", "2027-01-31", 510000, "USD", 40000, 8000000, 1, "2026-02-01T09:30:00Z"),
    ]
    with policies_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            "policy_id", "client_id", "line_of_business", "effective_date", "expiry_date",
            "written_premium", "currency", "deductible", "policy_limit",
            "endorsement_version", "updated_at"
        ])
        writer.writerows(policies)

    # 3. Generate claims_events_raw.jsonl (nested JSON + late updates + corrupt negative + policy limit breach + orphan policy)
    claims_path = output_dir / "claims_events_raw.jsonl"
    claim_events = [
        # Normal claim + subsequent reserve adjustment (only latest event_timestamp should win in Silver!)
        {
            "event_id": "EVT-9001",
            "claim_id": "CLM-5001",
            "policy_id": "POL-2026-001",
            "loss_date": "2026-02-14",
            "reported_date": "2026-02-16",
            "event_timestamp": "2026-02-16T10:00:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Multi-vehicle highway collision", "paid_amount": 45000.0, "case_reserve": 120000.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-12", "office": "Birmingham"}
        },
        {
            "event_id": "EVT-9002",
            "claim_id": "CLM-5001",
            "policy_id": "POL-2026-001",
            "loss_date": "2026-02-14",
            "reported_date": "2026-02-16",
            "event_timestamp": "2026-05-20T16:30:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Multi-vehicle highway collision", "paid_amount": 135000.0, "case_reserve": 80000.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-12", "office": "Birmingham"}
        },
        # Second fleet claim (small claim BELOW £25,000 deductible -> insured loss should be £0!)
        {
            "event_id": "EVT-9003",
            "claim_id": "CLM-5002",
            "policy_id": "POL-2026-001",
            "loss_date": "2026-07-04",
            "reported_date": "2026-07-05",
            "event_timestamp": "2026-07-05T09:15:00Z",
            "claim_status": "CLOSED",
            "loss_details": {"cause": "Minor depot reversing damage", "paid_amount": 18000.0, "case_reserve": 0.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-19", "office": "Birmingham"}
        },
        # Industrial fire claim in USD
        {
            "event_id": "EVT-9004",
            "claim_id": "CLM-5003",
            "policy_id": "POL-2026-002",
            "loss_date": "2026-04-19",
            "reported_date": "2026-04-20",
            "event_timestamp": "2026-04-20T11:45:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "CNC press electrical fire", "paid_amount": 380000.0, "case_reserve": 410000.0, "currency": "USD"},
            "adjuster": {"id": "ADJ-04", "office": "London"}
        },
        # Cold storage compressor failure
        {
            "event_id": "EVT-9005",
            "claim_id": "CLM-5004",
            "policy_id": "POL-2026-003",
            "loss_date": "2026-08-11",
            "reported_date": "2026-08-12",
            "event_timestamp": "2026-08-12T14:20:00Z",
            "claim_status": "CLOSED",
            "loss_details": {"cause": "Ammonia chiller outage spoilage", "paid_amount": 92000.0, "case_reserve": 0.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-22", "office": "Glasgow"}
        },
        # Massive Cyber ransomware event EXCEEDING policy limit (EUR 4,000,000 limit -> tests policy cap math!)
        {
            "event_id": "EVT-9006",
            "claim_id": "CLM-5005",
            "policy_id": "POL-2026-004",
            "loss_date": "2026-09-10",
            "reported_date": "2026-09-10",
            "event_timestamp": "2026-09-15T18:00:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Ransomware business interruption", "paid_amount": 1800000.0, "case_reserve": 3100000.0, "currency": "EUR"},
            "adjuster": {"id": "ADJ-08", "office": "London"}
        },
        # Commercial Property severe flood loss (high loss ratio alert client)
        {
            "event_id": "EVT-9007",
            "claim_id": "CLM-5006",
            "policy_id": "POL-2026-005",
            "loss_date": "2026-10-03",
            "reported_date": "2026-10-04",
            "event_timestamp": "2026-10-08T12:10:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Flash flood warehouse inundation", "paid_amount": 620000.0, "case_reserve": 540000.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-15", "office": "Manchester"}
        },
        # Marine storm cargo loss
        {
            "event_id": "EVT-9008",
            "claim_id": "CLM-5007",
            "policy_id": "POL-2026-006",
            "loss_date": "2026-06-22",
            "reported_date": "2026-06-28",
            "event_timestamp": "2026-06-28T08:50:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "North Sea container water ingress", "paid_amount": 195000.0, "case_reserve": 110000.0, "currency": "USD"},
            "adjuster": {"id": "ADJ-31", "office": "Bristol"}
        },
        # DATA QUALITY BUG #2: Corrupt negative paid_amount -> MUST route to silver_quarantine_claims!
        {
            "event_id": "EVT-9009",
            "claim_id": "CLM-5008",
            "policy_id": "POL-2026-005",
            "loss_date": "2026-10-12",
            "reported_date": "2026-10-13",
            "event_timestamp": "2026-10-13T07:30:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Corrupt EDI feed reversal", "paid_amount": -45000.0, "case_reserve": 10000.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-15", "office": "Manchester"}
        },
        # DATA QUALITY BUG #3: Orphan policy_id not in policy master -> MUST route to silver_quarantine_claims!
        {
            "event_id": "EVT-9010",
            "claim_id": "CLM-5009",
            "policy_id": "POL-9999-UNKNOWN",
            "loss_date": "2026-08-01",
            "reported_date": "2026-08-03",
            "event_timestamp": "2026-08-03T13:00:00Z",
            "claim_status": "OPEN",
            "loss_details": {"cause": "Unmatched legacy broker claim", "paid_amount": 75000.0, "case_reserve": 25000.0, "currency": "GBP"},
            "adjuster": {"id": "ADJ-99", "office": "London"}
        },
    ]

    with claims_path.open("w", encoding="utf-8") as f:
        for evt in claim_events:
            f.write(json.dumps(evt) + "\n")

    return {
        "signals": signals_path,
        "policies": policies_path,
        "claims": claims_path,
    }


if __name__ == "__main__":
    paths = generate_all()
    for name, path in paths.items():
        print(f"Generated {name}: {path}")
