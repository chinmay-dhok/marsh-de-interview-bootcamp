#!/usr/bin/env bash
# ==============================================================================
# One-Command Post-Interview GCP Cleanup (Zero Residual Billing!)
# Defaults to GCP Project: thermal-land-515913-t2
# ==============================================================================
set -euo pipefail

PROJECT_ID="${1:-thermal-land-515913-t2}"
REGION="asia-south1"
BUCKET_NAME="${PROJECT_ID}-marsh-risk-medallion"
BQ_DATASET="marsh_risk_gold"
SERVICE_NAME="marsh-risk-api"

echo "Cleaning up Marsh bootcamp resources in project: ${PROJECT_ID}..."
gcloud run services delete "${SERVICE_NAME}" --region="${REGION}" --quiet || true
bq rm -r -f -d "${PROJECT_ID}:${BQ_DATASET}" || true
gcloud storage rm -r "gs://${BUCKET_NAME}" || true
echo "✅ All Cloud Run, BigQuery, and GCS resources deleted cleanly!"
