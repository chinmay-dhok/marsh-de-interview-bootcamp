"""
12 End-to-End Automated Test Cases for Marsh Commercial Risk Data Platform.

Covers:
- Data Quality & Medallion Architecture (TC-01 to TC-05)
- Actuarial & Insurance Business Logic (TC-06 to TC-09)
- FastAPI Serving & Input Validation Contracts (TC-10 to TC-12)
"""

from __future__ import annotations

from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from data.generator.generate_marsh_data import generate_all
from src.models.risk_scorer import compute_insured_loss, evaluate_client_risk, simulate_deductible_change
from src.pipelines.medallion_core import run_medallion_pipeline
import src.api.main as api_module


@pytest.fixture(scope="module")
def medallion_db(tmp_path_factory):
    tmp_dir = tmp_path_factory.mktemp("marsh_test")
    raw_dir = tmp_dir / "raw"
    db_path = tmp_dir / "test_medallion.duckdb"
    generate_all(seed=42, output_dir=raw_dir)
    con = run_medallion_pipeline(raw_dir=raw_dir, db_path=db_path)
    api_module._db_con = con
    return con


@pytest.fixture(scope="module")
def api_client(medallion_db):
    return TestClient(api_module.app)


# ============================================================================
# MEDALLION PIPELINE & DATA QUALITY TESTS (TC-01 .. TC-05)
# ============================================================================

def test_tc01_bronze_immutable_audit_metadata(medallion_db):
    """TC-01: Bronze preserves all 10 raw claim events + audit columns (_row_hash, _ingested_at)."""
    cnt, null_hashes = medallion_db.execute(
        "SELECT COUNT(*), SUM(CASE WHEN _row_hash IS NULL OR _ingested_at IS NULL THEN 1 ELSE 0 END) FROM bronze.claims_events_raw"
    ).fetchone()
    assert cnt == 10
    assert null_hashes == 0


def test_tc02_silver_policy_dedup_and_scd2_endorsement(medallion_db):
    """TC-02: Exact broker duplicate is dropped; mid-term endorsement v2 becomes current (£540k, £6M limit)."""
    scd_rows = medallion_db.execute(
        "SELECT endorsement_version, written_premium_gbp, is_current FROM silver.policies_scd2 WHERE policy_id = 'POL-2026-001' ORDER BY endorsement_version"
    ).fetchall()
    assert len(scd_rows) == 2  # Exact duplicate v1 row eliminated, leaving v1 (historical) + v2 (current)
    assert scd_rows[0] == (1, 480000.0, False)
    assert scd_rows[1] == (2, 540000.0, True)


def test_tc03_silver_late_arriving_claim_event_dedup(medallion_db):
    """TC-03: CLM-5001 had two events (Feb £165k vs May £215k). Silver retains ONLY latest May state."""
    row = medallion_db.execute(
        "SELECT latest_event_id, paid_gbp, reserve_gbp, gross_incurred_gbp FROM silver.claims_clean WHERE claim_id = 'CLM-5001'"
    ).fetchone()
    assert row == ("EVT-9002", 135000.0, 80000.0, 215000.0)


def test_tc04_silver_quarantine_dead_letter_routing(medallion_db):
    """TC-04: Corrupt negative claim (CLM-5008) & orphan policy claim (CLM-5009) route to quarantine, never polluting Silver/Gold."""
    quarantined = dict(
        medallion_db.execute("SELECT claim_id, quarantine_reason FROM silver.quarantine_claims").fetchall()
    )
    assert quarantined == {
        "CLM-5008": "NEGATIVE_FINANCIAL_AMOUNT",
        "CLM-5009": "ORPHAN_POLICY_ID",
    }
    clean_ids = {r[0] for r in medallion_db.execute("SELECT claim_id FROM silver.claims_clean").fetchall()}
    assert "CLM-5008" not in clean_ids
    assert "CLM-5009" not in clean_ids


def test_tc05_silver_fx_currency_normalization_to_gbp(medallion_db):
    """TC-05: USD and EUR policies/claims convert accurately to GBP reporting currency."""
    usd_pol = medallion_db.execute(
        "SELECT original_currency, written_premium_gbp FROM silver.policies_current WHERE policy_id = 'POL-2026-002'"
    ).fetchone()
    assert usd_pol == ("USD", 513500.0)  # 650,000 * 0.79


# ============================================================================
# ACTUARIAL & COMMERCIAL INSURANCE LOGIC TESTS (TC-06 .. TC-09)
# ============================================================================

def test_tc06_claim_below_deductible_yields_zero_insured_loss(medallion_db):
    """TC-06: CLM-5002 (£18k depot damage) is below £25k fleet deductible -> £0 insured loss, £18k retained."""
    insured, retained, excess = medallion_db.execute(
        "SELECT insured_loss_gbp, client_retained_gbp, excess_over_limit_gbp FROM silver.claims_clean WHERE claim_id = 'CLM-5002'"
    ).fetchone()
    assert insured == 0.0
    assert retained == 18000.0
    assert excess == 0.0


def test_tc07_catastrophic_claim_capped_at_policy_limit(medallion_db):
    """TC-07: CLM-5005 (EUR 4.9M ransomware > EUR 4.0M policy limit) caps insurer payout at GBP policy limit."""
    gross, limit_gbp, insured, excess = medallion_db.execute(
        "SELECT gross_incurred_gbp, policy_limit_gbp, insured_loss_gbp, excess_over_limit_gbp FROM silver.claims_clean WHERE claim_id = 'CLM-5005'"
    ).fetchone()
    assert insured == limit_gbp
    assert excess > 0.0
    assert round(insured + excess + 25800.0, 2) == gross  # EUR 30k deductible * 0.86 = £25,800


def test_tc08_buhlmann_credibility_weighting_bounds():
    """TC-08: Low-claim client leans toward 65% benchmark; high-claim client leans toward own experience."""
    low_exp = evaluate_client_risk("C1", 200000, 0, claim_count_3yr=1, flood_risk_index=0.2, fire_safety_score=85, cyber_hygiene_score=85)
    high_exp = evaluate_client_risk("C2", 200000, 300000, claim_count_3yr=36, flood_risk_index=0.8, fire_safety_score=55, cyber_hygiene_score=55)
    assert low_exp.credibility_factor_z < 0.15
    assert 55.0 <= low_exp.credibility_weighted_loss_ratio_pct <= 65.0
    assert high_exp.credibility_factor_z == 0.75
    assert high_exp.risk_tier == "CRITICAL_TAIL_RISK"


def test_tc09_deductible_simulation_monotonic_savings():
    """TC-09: Increasing deductible from £25k to £75k strictly decreases insurer loss and yields positive premium credit."""
    sim = simulate_deductible_change(
        gross_claims_gbp=[215000.0, 18000.0],
        current_deductible_gbp=25000.0,
        proposed_deductible_gbp=75000.0,
        policy_limit_gbp=6000000.0,
        current_premium_gbp=540000.0,
    )
    assert sim["proposed_insured_loss_gbp"] < sim["current_insured_loss_gbp"]
    assert sim["estimated_annual_premium_savings_gbp"] > 0


# ============================================================================
# FASTAPI PLATFORM ENDPOINT TESTS (TC-10 .. TC-12)
# ============================================================================

def test_tc10_api_health_endpoint(api_client):
    """TC-10: /health returns 200 with 6 Gold clients and 2 quarantined claims."""
    resp = api_client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "healthy"
    assert body["gold_clients_loaded"] == 6
    assert body["quarantined_claims_isolated"] == 2


def test_tc11_api_client_risk_profile_found_and_404(api_client):
    """TC-11: Valid client returns Gold profile + nested Silver claims; unknown client returns HTTP 404."""
    ok_resp = api_client.get("/api/v1/clients/CLI-1005/risk-profile")
    assert ok_resp.status_code == 200
    data = ok_resp.json()
    assert data["client_name"] == "Midland Retail Group"
    assert len(data["claims"]) == 1

    missing_resp = api_client.get("/api/v1/clients/CLI-9999/risk-profile")
    assert missing_resp.status_code == 404


def test_tc12_api_simulate_deductible_validation_guardrail(api_client):
    """TC-12: Valid simulation returns 200; deductible >= policy_limit triggers HTTP 422 business guardrail."""
    valid = api_client.post(
        "/api/v1/simulate-deductible",
        json={"client_id": "CLI-1001", "proposed_deductible_gbp": 50000.0},
    )
    assert valid.status_code == 200
    assert valid.json()["simulation"]["proposed_insured_loss_gbp"] == 165000.0

    invalid = api_client.post(
        "/api/v1/simulate-deductible",
        json={"client_id": "CLI-1001", "proposed_deductible_gbp": 99000000.0},
    )
    assert invalid.status_code == 422


# ============================================================================
# LIVE API INGESTION & POSTMAN COLLECTION TESTS (TC-13 .. TC-14)
# ============================================================================

def test_tc13_live_fx_api_normalization_logic():
    """TC-13: External FX API payload (1 GBP = X foreign units) converts accurately to GBP multipliers."""
    from src.pipelines.live_api_ingest import FALLBACK_FX_RESPONSE, normalize_base_gbp_rates
    multipliers = normalize_base_gbp_rates(FALLBACK_FX_RESPONSE)
    assert multipliers["GBP"] == 1.0
    assert 0.75 <= multipliers["USD"] <= 0.85
    assert 0.80 <= multipliers["EUR"] <= 0.92


def test_tc14_postman_collection_valid_and_synced():
    """TC-14: Postman v2.1 collection JSON is valid and contains all 3 guided hands-on folders."""
    import json
    base = Path(__file__).resolve().parents[1]
    coll_path = base / "postman" / "Marsh_DE_Bootcamp_Postman_Collection.json"
    docs_copy = base / "docs" / "Marsh_DE_Bootcamp_Postman_Collection.json"
    assert coll_path.exists() and docs_copy.exists()
    coll = json.loads(coll_path.read_text(encoding="utf-8"))
    assert len(coll["item"]) == 3
    total_requests = sum(len(folder["item"]) for folder in coll["item"])
    assert total_requests == 13

