#!/usr/bin/env bash
# One-time GCP setup for Fletcher on Cloud Run: APIs, Artifact Registry, secrets, IAM.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="${GCP_SERVICE_NAME:-fletcher-bot}"
AR_REPO="${GCP_AR_REPO:-fletcher-bot}"

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null || true)}"
if [[ -z "$PROJECT_ID" || "$PROJECT_ID" == "(unset)" ]]; then
  echo "Set a GCP project: gcloud config set project YOUR_PROJECT_ID"
  exit 1
fi

echo "Project:  $PROJECT_ID"
echo "Region:   $REGION"
echo "Service:  $SERVICE_NAME"
echo

gcloud config set project "$PROJECT_ID"

echo "→ Enabling required APIs..."
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com

echo "→ Creating Artifact Registry repo (if missing)..."
if ! gcloud artifacts repositories describe "$AR_REPO" --location="$REGION" &>/dev/null; then
  gcloud artifacts repositories create "$AR_REPO" \
    --repository-format=docker \
    --location="$REGION" \
    --description="Fletcher code review bot"
fi

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
CLOUDBUILD_SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

grant_secret_access() {
  local secret_name="$1"
  gcloud secrets add-iam-policy-binding "$secret_name" \
    --member="serviceAccount:${RUNTIME_SA}" \
    --role="roles/secretmanager.secretAccessor" \
    --quiet >/dev/null
}

echo "→ Granting Cloud Build permission to deploy Cloud Run..."
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${CLOUDBUILD_SA}" \
  --role="roles/run.admin" \
  --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${CLOUDBUILD_SA}" \
  --role="roles/iam.serviceAccountUser" \
  --quiet >/dev/null

upsert_secret() {
  local secret_name="$1"
  local source_file="$2"

  if gcloud secrets describe "$secret_name" &>/dev/null; then
    echo "  updating secret: $secret_name"
    gcloud secrets versions add "$secret_name" --data-file="$source_file" >/dev/null
  else
    echo "  creating secret: $secret_name"
    gcloud secrets create "$secret_name" --data-file="$source_file" --replication-policy=automatic >/dev/null
  fi
  grant_secret_access "$secret_name"
}

upsert_secret_from_env() {
  local secret_name="$1"
  local env_value="$2"

  local tmp
  tmp="$(mktemp)"
  printf '%s' "$env_value" >"$tmp"
  upsert_secret "$secret_name" "$tmp"
  rm -f "$tmp"
}

# Load local .env when present (gitignored).
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

echo "→ Creating/updating secrets in Secret Manager..."

if [[ -n "${PRIVATE_KEY_PATH:-}" && -f "$PRIVATE_KEY_PATH" ]]; then
  upsert_secret "fletcher-github-private-key" "$PRIVATE_KEY_PATH"
elif [[ -n "${PRIVATE_KEY:-}" ]]; then
  upsert_secret_from_env "fletcher-github-private-key" "${PRIVATE_KEY//\\n/$'\n'}"
elif [[ -f private-key.pem ]]; then
  upsert_secret "fletcher-github-private-key" "private-key.pem"
else
  echo "  skip fletcher-github-private-key (set PRIVATE_KEY, PRIVATE_KEY_PATH, or add private-key.pem)"
fi

if [[ -n "${WEBHOOK_SECRET:-}" ]]; then
  upsert_secret_from_env "fletcher-webhook-secret" "$WEBHOOK_SECRET"
else
  echo "  skip fletcher-webhook-secret (set WEBHOOK_SECRET in .env)"
fi

LLM_PROVIDER="${LLM_PROVIDER:-anthropic}"
case "$LLM_PROVIDER" in
  anthropic)
    if [[ -n "${ANTHROPIC_API_KEY:-}" ]]; then
      upsert_secret_from_env "fletcher-anthropic-api-key" "$ANTHROPIC_API_KEY"
    else
      echo "  skip fletcher-anthropic-api-key (set ANTHROPIC_API_KEY in .env)"
    fi
    ;;
  openai)
    if [[ -n "${OPENAI_API_KEY:-}" ]]; then
      upsert_secret_from_env "fletcher-openai-api-key" "$OPENAI_API_KEY"
    else
      echo "  skip fletcher-openai-api-key (set OPENAI_API_KEY in .env)"
    fi
    ;;
  gemini)
    if [[ -n "${GOOGLE_GENERATIVE_AI_API_KEY:-}" ]]; then
      upsert_secret_from_env "fletcher-gemini-api-key" "$GOOGLE_GENERATIVE_AI_API_KEY"
    else
      echo "  skip fletcher-gemini-api-key (set GOOGLE_GENERATIVE_AI_API_KEY in .env)"
    fi
    ;;
  *)
    echo "Unknown LLM_PROVIDER: $LLM_PROVIDER"
    exit 1
    ;;
esac

echo
echo "Setup complete."
echo
echo "Next:"
echo "  ./scripts/gcloud-deploy.sh"
echo
echo "After deploy, set GitHub App webhook to:"
echo "  https://<service-url>/api/github/webhooks"
