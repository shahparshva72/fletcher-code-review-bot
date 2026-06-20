#!/usr/bin/env bash
# Build and deploy Fletcher to Cloud Run (direct deploy from source).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="${GCP_SERVICE_NAME:-fletcher-bot}"
TIMEOUT="${GCP_TIMEOUT:-900}"
MIN_INSTANCES="${GCP_MIN_INSTANCES:-1}"
MEMORY="${GCP_MEMORY:-512Mi}"

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "Set a GCP project: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

APP_ID="${APP_ID:-}"
LLM_PROVIDER="${LLM_PROVIDER:-anthropic}"
LLM_MODEL="${LLM_MODEL:-}"
LOG_LEVEL="${LOG_LEVEL:-info}"

if [[ -z "$APP_ID" ]]; then
  echo "APP_ID is required (GitHub App ID). Set it in .env or export APP_ID=..."
  exit 1
fi

if [[ -z "$LLM_MODEL" ]]; then
  echo "LLM_MODEL is required. Set it in .env or export LLM_MODEL=..."
  exit 1
fi

gcloud config set project "$PROJECT_ID"

SECRETS=(
  "PRIVATE_KEY=fletcher-github-private-key:latest"
  "WEBHOOK_SECRET=fletcher-webhook-secret:latest"
)

case "$LLM_PROVIDER" in
  anthropic) SECRETS+=("ANTHROPIC_API_KEY=fletcher-anthropic-api-key:latest") ;;
  openai) SECRETS+=("OPENAI_API_KEY=fletcher-openai-api-key:latest") ;;
  gemini) SECRETS+=("GOOGLE_GENERATIVE_AI_API_KEY=fletcher-gemini-api-key:latest") ;;
  *)
    echo "Unknown LLM_PROVIDER: $LLM_PROVIDER (anthropic | openai | gemini)"
    exit 1
    ;;
esac

SECRETS_ARG="$(IFS=,; echo "${SECRETS[*]}")"
ENV_VARS="APP_ID=${APP_ID},LLM_PROVIDER=${LLM_PROVIDER},LLM_MODEL=${LLM_MODEL},LOG_LEVEL=${LOG_LEVEL},HOST=0.0.0.0"

echo "Deploying $SERVICE_NAME to Cloud Run..."
echo "  project:  $PROJECT_ID"
echo "  region:   $REGION"
echo "  provider: $LLM_PROVIDER"
echo

gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --region "$REGION" \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --timeout "$TIMEOUT" \
  --min-instances "$MIN_INSTANCES" \
  --memory "$MEMORY" \
  --set-secrets "$SECRETS_ARG" \
  --set-env-vars "$ENV_VARS"

SERVICE_URL="$(gcloud run services describe "$SERVICE_NAME" --region "$REGION" --format='value(status.url)')"

echo
echo "Deployed: $SERVICE_URL"
echo
echo "Set GitHub App webhook URL to:"
echo "  ${SERVICE_URL}/api/github/webhooks"
echo
echo "Ensure WEBHOOK_SECRET matches your GitHub App webhook secret."
echo "View logs:"
echo "  gcloud run services logs read $SERVICE_NAME --region $REGION"
