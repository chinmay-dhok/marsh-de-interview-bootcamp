"""
Hands-On API Ingestion Pipeline (Pulling Data FROM External & Google REST APIs into Bronze).

Why this script matters for your Marsh Interview:
Data Engineers interact with APIs in TWO directions:
  1. INGESTION (Inbound): Python calls external REST APIs (FX currency rates, weather/flood hazard feeds,
     Google Cloud APIs) -> lands raw JSON into the Bronze Layer with `_ingested_at` metadata.
  2. SERVING (Outbound): FastAPI (`src/api/main.py`) exposes Gold tables as a REST API to dashboards/portals.

Run this script directly to watch live HTTP GET calls in action:
    .venv/bin/python -m src.pipelines.live_api_ingest
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import httpx

BASE_DIR = Path(__file__).resolve().parents[2]
API_BRONZE_DIR = BASE_DIR / "data" / "raw" / "api_bronze"

# Safe offline fallback rates if run inside an air-gapped CI container without internet
FALLBACK_FX_RESPONSE = {
    "amount": 1.0,
    "base": "GBP",
    "date": "2026-11-26",
    "rates": {"CAD": 1.77, "EUR": 1.16, "INR": 107.4, "USD": 1.27},
}


def normalize_base_gbp_rates(api_payload: dict[str, Any]) -> dict[str, float]:
    """
    Converts Frankfurter API response (`1 GBP = X Foreign Currency`) into
    multipliers that convert Foreign Currency -> GBP (`rate_to_gbp = 1 / X`).
    """
    rates = api_payload.get("rates", {})
    normalized: dict[str, float] = {"GBP": 1.0}
    for currency, per_gbp in rates.items():
        if per_gbp and float(per_gbp) > 0:
            normalized[currency.upper()] = round(1.0 / float(per_gbp), 4)
    return normalized


def fetch_json_with_audit(url: str, params: dict[str, Any] | None = None, timeout_sec: float = 8.0) -> dict[str, Any]:
    """Performs an HTTP GET call and wraps the raw JSON payload in a Bronze audit envelope."""
    with httpx.Client(timeout=timeout_sec) as client:
        resp = client.get(url, params=params)
        resp.raise_for_status()
        payload = resp.json()

    return {
        "_ingested_at": datetime.now(timezone.utc).isoformat(),
        "_source_url": str(resp.url),
        "_http_status": resp.status_code,
        "payload": payload,
    }


def ingest_live_public_and_google_apis(output_dir: Path = API_BRONZE_DIR) -> dict[str, Path]:
    """
    Calls 3 free, zero-key REST APIs and writes Bronze JSON snapshots:
    1. Frankfurter ECB Currency API  -> Live GBP/USD/EUR/CAD/INR FX rates
    2. Open-Meteo Weather API        -> Live Manchester UK rainfall & wind-gust flood risk
    3. Google API Discovery Service  -> Official Google BigQuery v2 API metadata
    """
    output_dir.mkdir(parents=True, exist_ok=True)
    saved_files: dict[str, Path] = {}

    targets = [
        (
            "fx_rates_frankfurter",
            "https://api.frankfurter.dev/v1/latest",
            {"base": "GBP", "symbols": "USD,EUR,CAD,INR"},
        ),
        (
            "uk_flood_weather_openmeteo",
            "https://api.open-meteo.com/v1/forecast",
            {
                "latitude": 53.4808,
                "longitude": -2.2426,
                "daily": "precipitation_sum,wind_gusts_10m_max",
                "timezone": "Europe/London",
            },
        ),
        (
            "google_bigquery_discovery",
            "https://discovery.googleapis.com/discovery/v1/apis",
            {"name": "bigquery", "preferred": "true"},
        ),
    ]

    for name, url, params in targets:
        out_path = output_dir / f"{name}.json"
        try:
            envelope = fetch_json_with_audit(url, params=params)
        except Exception as exc:
            envelope = {
                "_ingested_at": datetime.now(timezone.utc).isoformat(),
                "_source_url": url,
                "_http_status": 0,
                "_fallback_reason": str(exc),
                "payload": FALLBACK_FX_RESPONSE if name == "fx_rates_frankfurter" else {},
            }
        out_path.write_text(json.dumps(envelope, indent=2), encoding="utf-8")
        saved_files[name] = out_path

    return saved_files


if __name__ == "__main__":
    print("🌐 Calling Live Free APIs (Frankfurter FX, Open-Meteo UK Weather, Google Discovery API)...")
    files = ingest_live_public_and_google_apis()
    for key, path in files.items():
        data = json.loads(path.read_text(encoding="utf-8"))
        print(f"  ✅ Saved {key} (HTTP {data['_http_status']}) -> {path}")
        if key == "fx_rates_frankfurter" and data.get("payload"):
            print(f"     Normalized multipliers to GBP: {normalize_base_gbp_rates(data['payload'])}")
