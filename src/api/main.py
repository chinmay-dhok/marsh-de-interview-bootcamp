"""
Marsh Risk Consulting REST API (FastAPI + GCP Cloud Run Ready).

Directly fulfills JD requirement:
"Deploy API on the platform by understanding the technical ask"
"Use advanced analytics to augment consulting deliverables with data backed outputs"
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

from src.models.risk_scorer import simulate_deductible_change
from src.pipelines.medallion_core import WAREHOUSE_PATH, run_medallion_pipeline

_db_con = None


def get_con():
    global _db_con
    if _db_con is None:
        _db_con = run_medallion_pipeline(db_path=WAREHOUSE_PATH)
    return _db_con


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_con()
    yield


app = FastAPI(
    title="Marsh Commercial Risk & Actuarial Analytics API",
    description="Serves Gold-layer Loss Ratios, Credibility-Weighted Risk Scores, and Deductible What-If Simulations.",
    version="1.0.0",
    lifespan=lifespan,
)


class DeductibleSimulationRequest(BaseModel):
    client_id: str = Field(..., examples=["CLI-1001"])
    proposed_deductible_gbp: float = Field(..., gt=0, description="New deductible in GBP to test", examples=[50000.0])


@app.get("/health")
def health_check() -> dict[str, Any]:
    con = get_con()
    gold_count = con.execute("SELECT COUNT(*) FROM gold.client_risk_summary").fetchone()[0]
    quarantine_count = con.execute("SELECT COUNT(*) FROM silver.quarantine_claims").fetchone()[0]
    return {
        "status": "healthy",
        "service": "marsh-risk-consulting-api",
        "gold_clients_loaded": gold_count,
        "quarantined_claims_isolated": quarantine_count,
    }


@app.get("/api/v1/portfolio/top-risks")
def get_top_risks(limit: int = Query(default=5, ge=1, le=50)) -> list[dict[str, Any]]:
    con = get_con()
    cursor = con.execute(
        """
        SELECT
            client_id, client_name, industry_sector, line_of_business,
            earned_premium_gbp, total_insured_loss_gbp, loss_ratio_pct,
            credibility_weighted_loss_ratio_pct, composite_risk_score,
            risk_tier, recommended_premium_adjustment_pct
        FROM gold.client_risk_summary
        ORDER BY composite_risk_score DESC
        LIMIT ?
        """,
        [limit],
    )
    cols = [d[0] for d in cursor.description]
    return [dict(zip(cols, row)) for row in cursor.fetchall()]


@app.get("/api/v1/clients/{client_id}/risk-profile")
def get_client_risk_profile(client_id: str) -> dict[str, Any]:
    con = get_con()
    cursor = con.execute("SELECT * FROM gold.client_risk_summary WHERE client_id = ?", [client_id])
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail=f"Client '{client_id}' not found in Gold risk mart.")
    cols = [d[0] for d in cursor.description]
    profile = dict(zip(cols, row))

    claims_cur = con.execute(
        """
        SELECT claim_id, loss_date, claim_status, loss_cause, gross_incurred_gbp, insured_loss_gbp, client_retained_gbp
        FROM silver.claims_clean
        WHERE client_id = ?
        ORDER BY loss_date DESC
        """,
        [client_id],
    )
    claim_cols = [d[0] for d in claims_cur.description]
    profile["claims"] = [dict(zip(claim_cols, r)) for r in claims_cur.fetchall()]
    return profile


@app.post("/api/v1/simulate-deductible")
def post_simulate_deductible(req: DeductibleSimulationRequest) -> dict[str, Any]:
    con = get_con()
    pol = con.execute(
        "SELECT policy_id, written_premium_gbp, deductible_gbp, policy_limit_gbp FROM silver.policies_current WHERE client_id = ?",
        [req.client_id],
    ).fetchone()
    if not pol:
        raise HTTPException(status_code=404, detail=f"Active policy for client '{req.client_id}' not found.")

    policy_id, premium_gbp, curr_ded_gbp, limit_gbp = pol
    if req.proposed_deductible_gbp >= limit_gbp:
        raise HTTPException(
            status_code=422,
            detail=f"Proposed deductible (£{req.proposed_deductible_gbp:,.0f}) must be strictly less than policy limit (£{limit_gbp:,.0f}).",
        )

    gross_claims = [
        r[0]
        for r in con.execute(
            "SELECT gross_incurred_gbp FROM silver.claims_clean WHERE client_id = ?",
            [req.client_id],
        ).fetchall()
    ]

    sim = simulate_deductible_change(
        gross_claims_gbp=gross_claims,
        current_deductible_gbp=curr_ded_gbp,
        proposed_deductible_gbp=req.proposed_deductible_gbp,
        policy_limit_gbp=limit_gbp,
        current_premium_gbp=premium_gbp,
    )
    return {
        "client_id": req.client_id,
        "policy_id": policy_id,
        "claim_sample_size": len(gross_claims),
        "simulation": sim,
    }
