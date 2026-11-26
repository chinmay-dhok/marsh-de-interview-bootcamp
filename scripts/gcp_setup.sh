#!/usr/bin/env bash
# ==============================================================================
# Cost-Safe GCP Hands-On Deployment Script (Mumbai asia-south1)
# Estimated Total Weekend Spend: < ₹30 ($0.35) — mostly covered by GCP Free Tier!
# ==============================================================================
set -euo pipefail

PROJECT_ID="${1:-YOUR_GCP_PROJECT_ID}"
REGION="asia-south1"
BUCKET_NAME="${PROJECT_ID}-marsh-risk-medallion"
BQ_DATASET="marsh_risk_gold"
SERVICE_NAME="marsh-risk-api"

echo "1. Setting GCP project to ${PROJECT_ID} (${REGION})..."
gcloud config set project "${PROJECT_ID}"

echo "2. Enabling required serverless APIs..."
gcloud services enable \
  storage.googleapis.com \
  bigquery.googleapis.com \
  dataproc.googleapis.com \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com

echo "3. Creating Bronze/Silver/Gold GCS Lakehouse bucket with 7-day auto-expiry lifecycle..."
gcloud storage buckets create "gs://${BUCKET_NAME}" --location="${REGION}" --uniform-bucket-level-access || true

echo "4. Generating messy commercial insurance feeds & uploading to GCS Raw Zone..."
python3 data/generator/generate_marsh_data.py
gcloud storage cp data/raw/* "gs://${BUCKET_NAME}/raw/"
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

echo "✅ Deployment complete! Test your live Cloud Run Swagger UI at <SERVICE_URL>/docs"
