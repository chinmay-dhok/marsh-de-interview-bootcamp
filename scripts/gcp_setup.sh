#!/usr/bin/env bash
# ==============================================================================
# Cost-Safe GCP Hands-On Deployment Script (Mumbai asia-south1)
# Pre-configured for GCP Project: Learning and Development (thermal-land-515913-t2)
# Estimated Total Weekend Spend: < ₹30 ($0.35) — mostly covered by GCP Free Tier!
# ==============================================================================
set -euo pipefail

PROJECT_ID="${1:-thermal-land-515913-t2}"
REGION="asia-south1"
BUCKET_NAME="${PROJECT_ID}-marsh-risk-medallion"
BQ_DATASET="marsh_risk_gold"
SERVICE_NAME="marsh-risk-api"

echo "1. Setting active GCP project to ${PROJECT_ID} (${REGION})..."
gcloud config set project "${PROJECT_ID}"

ACTIVE_ACCOUNT="$(gcloud config get-value account 2>/dev/null || true)"
echo "   Signed in as: ${ACTIVE_ACCOUNT}"
echo "   💡 Note: If you currently only hold 'Project IAM Admin', grant yourself Least-Privilege Data Engineering roles first:"
echo "      for ROLE in roles/serviceusage.serviceUsageAdmin roles/storage.admin roles/bigquery.admin roles/dataproc.editor roles/run.admin roles/cloudbuild.builds.editor roles/iam.serviceAccountUser; do"
echo "        gcloud projects add-iam-policy-binding ${PROJECT_ID} --member=\"user:\${ACTIVE_ACCOUNT}\" --role=\"\${ROLE}\" >/dev/null"
echo "      done"

echo "2. Enabling required serverless APIs..."
gcloud services enable \
  storage.googleapis.com \
  bigquery.googleapis.com \
  dataproc.googleapis.com \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com

echo "3. Creating Bronze/Silver/Gold GCS Lakehouse bucket..."
gcloud storage buckets create "gs://${BUCKET_NAME}" --location="${REGION}" --uniform-bucket-level-access || true

echo "4. Generating messy commercial insurance feeds + live API snapshots & uploading to GCS..."
python3 data/generator/generate_marsh_data.py
python3 -m src.pipelines.live_api_ingest || true
gcloud storage cp -r data/raw/* "gs://${BUCKET_NAME}/raw/"
gcloud storage cp src/pipelines/pyspark_medallion_job.py "gs://${BUCKET_NAME}/jobs/"

echo "5. Creating BigQuery Gold Dataset (${BQ_DATASET}) in ${REGION}..."
bq --location="${REGION}" mk --dataset "${PROJECT_ID}:${BQ_DATASET}" || true

echo "6. Submitting PySpark Medallion Job to Dataproc Serverless (Zero cluster idle cost!)..."
gcloud dataproc batches submit pyspark "gs://${BUCKET_NAME}/jobs/pyspark_medallion_job.py" \
  --region="${REGION}" \
  --batch="marsh-medallion-$(date +%s)" \
  --version="2.2" \
  -- \
  --input="gs://${BUCKET_NAME}/raw" \
  --output="gs://${BUCKET_NAME}/medallion" \
  --bq-dataset="${PROJECT_ID}.${BQ_DATASET}"

echo "7. Deploying FastAPI Risk Consulting Service to Cloud Run (min-instances=0, max-instances=1)..."
gcloud run deploy "${SERVICE_NAME}" \
  --source . \
  --region "${REGION}" \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=1 \
  --memory=512Mi \
  --cpu=1

echo "✅ Deployment complete! Test your live Cloud Run URL in Chrome (/docs) or import into Postman!"
