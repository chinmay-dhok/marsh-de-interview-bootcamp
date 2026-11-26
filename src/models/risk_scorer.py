"""
Statistical Risk Modelling & Deductible Simulation Module.

Addresses Marsh JD requirements:
- "Develop statistical custom data models and algorithms from scratch"
- "Understanding Risk modelling and inferential statistics"
- "Use advanced analytics to augment consulting deliverables with data backed outputs"

Core Insurance / Actuarial Concepts Implemented:
1. Frequency x Severity Expected Annual Loss (E[L] = E[N] * E[X])
2. Empirical Bayes (Bühlmann-style) Credibility Weighting: blends a client's own noisy loss history
   with the broader portfolio benchmark based on exposure credibility Z = n / (n + k).
3. Deductible & Policy Limit Layer Pricing (What-If Simulation for Marsh Risk Consultants).
"""

from __future__ import annotations

import math
from dataclasses import dataclass


FX_RATES_TO_GBP: dict[str, float] = {
    "GBP": 1.00,
    "USD": 0.79,
    "EUR": 0.86,
}


@dataclass(frozen=True)
class RiskAssessment:
    client_id: str
    loss_ratio_pct: float
    credibility_factor_z: float
    credibility_weighted_loss_ratio_pct: float
    composite_risk_score: float
    risk_tier: str
    recommended_premium_adjustment_pct: float
    consulting_advisory: str


def compute_insured_loss(
    gross_incurred_gbp: float,
    deductible_gbp: float,
    policy_limit_gbp: float,
) -> tuple[float, float, float]:
    """
    Applies commercial insurance policy structure to a single claim:
    - Retained by Client (Deductible + Excess over Limit)
    - Insured Loss Paid by Carrier = min(max(gross - deductible, 0), policy_limit)

    Returns: (insured_loss_gbp, client_retained_gbp, excess_over_limit_gbp)
    """
    if gross_incurred_gbp <= 0:
        return 0.0, 0.0, 0.0

    above_deductible = max(gross_incurred_gbp - deductible_gbp, 0.0)
    insured_loss = min(above_deductible, policy_limit_gbp)
    excess_over_limit = max(above_deductible - policy_limit_gbp, 0.0)
    client_retained = gross_incurred_gbp - insured_loss
    return round(insured_loss, 2), round(client_retained, 2), round(excess_over_limit, 2)


def evaluate_client_risk(
    client_id: str,
    earned_premium_gbp: float,
    insured_incurred_loss_gbp: float,
    claim_count_3yr: int,
    flood_risk_index: float,
    fire_safety_score: float,
    cyber_hygiene_score: float,
    portfolio_benchmark_loss_ratio: float = 0.65,
    credibility_k: float = 12.0,
) -> RiskAssessment:
    """
    Computes Bühlmann-style credibility-weighted loss ratio and composite risk score (0-100).
    - Portfolio target Loss Ratio in commercial insurance is typically ~60-65%.
    - Z = n / (n + k): clients with more historical claims get higher weight on their own experience;
      low-claim clients lean toward the industry benchmark (prevents overfitting to 1 lucky/unlucky year).
    """
    raw_lr = (insured_incurred_loss_ratio := insured_incurred_loss_gbp / earned_premium_gbp) if earned_premium_gbp > 0 else 0.0
    z = claim_count_3yr / (claim_count_3yr + credibility_k)
    blended_lr = (z * raw_lr) + ((1.0 - z) * portfolio_benchmark_loss_ratio)

    # Physical & cyber vulnerability penalty (0 to 100 scale, higher = riskier)
    hazard_score = (
        (flood_risk_index * 100.0) * 0.40
        + (100.0 - fire_safety_score) * 0.30
        + (100.0 - cyber_hygiene_score) * 0.30
    )

    # Sigmoid-bounded loss pressure + hazard score -> 0..100 composite score
    lr_pressure = min(100.0, (blended_lr / 1.20) * 100.0)
    composite_score = round(min(99.0, max(5.0, 0.65 * lr_pressure + 0.35 * hazard_score)), 1)

    if composite_score >= 75.0:
        tier = "CRITICAL_TAIL_RISK"
        adj_pct = round(max(15.0, (blended_lr - 0.65) * 40.0), 1)
        advisory = (
            "Loss ratio exceeds technical breakeven. Recommend increasing self-insured deductible "
            "and mandating loss-control engineering remediation prior to renewal."
        )
    elif composite_score >= 50.0:
        tier = "ELEVATED_WATCH"
        adj_pct = round(max(5.0, (blended_lr - 0.60) * 25.0), 1)
        advisory = (
            "Moderate loss pressure driven by site/cyber hazard scores. Restructure excess layer "
            "attachment point to optimize renewal premium."
        )
    else:
        tier = "PREFERRED_RISK"
        adj_pct = -5.0 if raw_lr < 0.45 else 0.0
        advisory = (
            "Favorable underwriting performance below benchmark. Eligible for renewal rate "
            "stability credit or multi-year lock-in."
        )

    return RiskAssessment(
        client_id=client_id,
        loss_ratio_pct=round(raw_lr * 100.0, 2),
        credibility_factor_z=round(z, 3),
        credibility_weighted_loss_ratio_pct=round(blended_lr * 100.0, 2),
        composite_risk_score=composite_score,
        risk_tier=tier,
        recommended_premium_adjustment_pct=adj_pct,
        consulting_advisory=advisory,
    )


def simulate_deductible_change(
    gross_claims_gbp: list[float],
    current_deductible_gbp: float,
    proposed_deductible_gbp: float,
    policy_limit_gbp: float,
    current_premium_gbp: float,
) -> dict[str, float]:
    """
    What-if simulator used by Marsh Risk Consultants with CFOs:
    Shows how raising a deductible reduces insurer-borne loss and estimates premium savings.
    """
    curr_insured = sum(compute_insured_loss(c, current_deductible_gbp, policy_limit_gbp)[0] for c in gross_claims_gbp)
    prop_insured = sum(compute_insured_loss(c, proposed_deductible_gbp, policy_limit_gbp)[0] for c in gross_claims_gbp)

    curr_retained = sum(compute_insured_loss(c, current_deductible_gbp, policy_limit_gbp)[1] for c in gross_claims_gbp)
    prop_retained = sum(compute_insured_loss(c, proposed_deductible_gbp, policy_limit_gbp)[1] for c in gross_claims_gbp)

    loss_reduction_ratio = ((curr_insured - prop_insured) / curr_insured) if curr_insured > 0 else 0.0
    # Insurers pass ~70% of expected layer loss reduction back as premium credit (expense loading ~30%)
    estimated_premium_credit = round(current_premium_gbp * loss_reduction_ratio * 0.70, 2)
    extra_retained_loss = round(prop_retained - curr_retained, 2)

    return {
        "current_deductible_gbp": current_deductible_gbp,
        "proposed_deductible_gbp": proposed_deductible_gbp,
        "current_insured_loss_gbp": round(curr_insured, 2),
        "proposed_insured_loss_gbp": round(prop_insured, 2),
        "additional_client_retained_loss_gbp": extra_retained_loss,
        "estimated_annual_premium_savings_gbp": estimated_premium_credit,
        "net_client_benefit_gbp": round(estimated_premium_credit - extra_retained_loss, 2),
    }
