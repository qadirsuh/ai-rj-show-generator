#!/usr/bin/env bash
# Deploy Awaaz.fm to Cloud Run (project billed to the DevFest Buildathon event credit).
#
#   ./cloudrun/deploy.sh
#
# What it does:
#   1. Stores the API keys from .env in Secret Manager (never in the image or the code).
#   2. Lets the Cloud Run runtime account read those secrets and use Firestore.
#   3. Builds the Dockerfile with Cloud Build and deploys it to Cloud Run (asia-south1).
#
# Needs: gcloud signed in (gcloud auth login) and GEMINI_API_KEY_CLOUD in .env
# (an AI Studio key created in the same project, so Gemini usage bills to that project).
# To deploy with another key from .env instead:  GEMINI_KEY_VAR=GEMINI_API_KEY ./cloudrun/deploy.sh
# To call Gemini through Vertex AI in this project (billed to the project's credits, no key):
#   GEMINI_BACKEND=vertex GEMINI_KEY_VAR=GEMINI_API_KEY ./cloudrun/deploy.sh
set -euo pipefail

PROJECT="${PROJECT:-awaaz-fm-rj-show-generator}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-awaaz-fm}"
cd "$(dirname "$0")/.."

# Read one variable from .env without printing it.
env_value() {
  node -e '
    const fs = require("fs");
    for (const line of fs.readFileSync(".env", "utf8").split("\n")) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && m[1] === process.argv[1]) process.stdout.write(m[2].trim().replace(/^["\x27]|["\x27]$/g, ""));
    }' "$1"
}

# Create the secret, or add a new version if it already exists.
put_secret() {
  local name="$1" var="$2" value
  value="$(env_value "$var")"
  if [ -z "$value" ]; then
    echo "✗ $var is missing in .env" >&2
    exit 1
  fi
  if gcloud secrets describe "$name" --project "$PROJECT" >/dev/null 2>&1; then
    printf '%s' "$value" | gcloud secrets versions add "$name" --data-file=- --project "$PROJECT" --quiet >/dev/null
  else
    printf '%s' "$value" | gcloud secrets create "$name" --data-file=- --replication-policy=automatic --project "$PROJECT" --quiet >/dev/null
  fi
  echo "✓ secret $name (from $var)"
}

echo "→ Project $PROJECT, region $REGION, service $SERVICE"

put_secret gemini-api-key "${GEMINI_KEY_VAR:-GEMINI_API_KEY_CLOUD}"
put_secret elevenlabs-api-key ELEVENLABS_API_KEY
put_secret uplift-api-key UPLIFT_API_KEY

PROJECT_NUMBER="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
RUNTIME_SA="${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"
for role in roles/secretmanager.secretAccessor roles/datastore.user roles/aiplatform.user; do
  gcloud projects add-iam-policy-binding "$PROJECT" \
    --member="serviceAccount:${RUNTIME_SA}" --role="$role" --condition=None --format=none --quiet
  echo "✓ $RUNTIME_SA has $role"
done

echo "→ Building and deploying (Cloud Build, a few minutes)…"
gcloud run deploy "$SERVICE" \
  --project "$PROJECT" \
  --region "$REGION" \
  --source . \
  --allow-unauthenticated \
  --set-secrets "GEMINI_API_KEY=gemini-api-key:latest,ELEVENLABS_API_KEY=elevenlabs-api-key:latest,UPLIFT_API_KEY=uplift-api-key:latest" \
  --set-env-vars "FIRESTORE_PROJECT_ID=${PROJECT},GEMINI_BACKEND=${GEMINI_BACKEND:-apikey}" \
  --memory 1Gi \
  --cpu 1 \
  --timeout 600 \
  --min-instances 0 \
  --max-instances 2 \
  --quiet

URL="$(gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" --format='value(status.url)')"
echo
echo "✓ Deployed: $URL"
echo "  Check:    curl -s $URL/api/store/status"
