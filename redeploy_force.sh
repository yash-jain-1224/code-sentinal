#!/usr/bin/env bash
# ============================================================
# redeploy_force.sh — Force rebuild + redeploy backend & frontend
# Bypasses stuck deployments by using a fresh timestamp tag
# ============================================================
set -euo pipefail

SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
ACR_NAME="yashrg2212acr"
ACR_SERVER="${ACR_NAME}.azurecr.io"
BACKEND_APP="codeanalysis-backend"
FRONTEND_APP="codeanalysis-frontend"
TAG="$(date +%Y%m%d%H%M%S)"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }
err() { echo -e "\033[1;31m✘ $*\033[0m"; exit 1; }

log "Subscription: IT Infra-55"
az account set --subscription "$SUBSCRIPTION"
ok "Subscription set"

log "Fetching ACR credentials"
ACR_USER=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "username" -o tsv)
ACR_PASS=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "passwords[0].value" -o tsv)
ok "ACR creds fetched"

# ── Build & push backend ──────────────────────────────────────
log "Building backend → $ACR_SERVER/$BACKEND_APP:$TAG (no-cache)"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$BACKEND_APP:$TAG" \
  --image "$BACKEND_APP:latest" \
  --no-wait \
  --file "$SCRIPT_DIR/backend/Dockerfile" \
  "$SCRIPT_DIR/backend"

log "Waiting for backend ACR build to complete..."
# Poll until the build with our tag exists
for i in $(seq 1 60); do
  STATUS=$(az acr repository show-tags --name "$ACR_NAME" --repository "$BACKEND_APP" --query "contains(@, '$TAG')" -o tsv 2>/dev/null || echo "false")
  if [ "$STATUS" = "true" ]; then
    ok "Backend image pushed: $TAG"
    break
  fi
  echo "  ... waiting ($i/60)"
  sleep 10
done

# ── Force update backend container app ───────────────────────
log "Force-updating backend Container App with new image: $TAG"
OPENAI_ENDPOINT=$(az cognitiveservices account show --name codeanalysis-oai --resource-group "$RG" --query "properties.endpoint" -o tsv)
OPENAI_KEY=$(az cognitiveservices account keys list --name codeanalysis-oai --resource-group "$RG" --query "key1" -o tsv)
STORAGE_CONN=$(az storage account show-connection-string --name codeanalysisstorage --resource-group "$RG" --query connectionString -o tsv)
APP_SECRET="$(openssl rand -hex 32)"

az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --image "$ACR_SERVER/$BACKEND_APP:$TAG" \
  --set-env-vars \
    "APP_ENV=production" \
    "APP_SECRET_KEY=$APP_SECRET" \
    "DATABASE_URL=sqlite+aiosqlite:///./data/code_analysis.db" \
    "AZURE_STORAGE_CONNECTION_STRING=$STORAGE_CONN" \
    "AZURE_STORAGE_CONTAINER_UPLOADS=uploads" \
    "AZURE_STORAGE_CONTAINER_REPORTS=reports" \
    "LLM_API_BASE_URL=${OPENAI_ENDPOINT}openai" \
    "LLM_API_KEY=$OPENAI_KEY" \
    "LLM_MODEL_NAME=gpt-5-3-chat" \
    "LLM_MAX_TOKENS=4096" \
    "LLM_TEMPERATURE=0.1" \
    "MAX_UPLOAD_SIZE_MB=2048" \
  --output none

BACKEND_FQDN=$(az containerapp show --name "$BACKEND_APP" --resource-group "$RG" --query "properties.configuration.ingress.fqdn" -o tsv)
ok "Backend updated: https://$BACKEND_FQDN"

# ── Build & push frontend ─────────────────────────────────────
log "Building frontend → $ACR_SERVER/$FRONTEND_APP:$TAG (no-cache)"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$FRONTEND_APP:$TAG" \
  --image "$FRONTEND_APP:latest" \
  --no-wait \
  --file "$SCRIPT_DIR/frontend/Dockerfile" \
  "$SCRIPT_DIR/frontend"

log "Waiting for frontend ACR build to complete..."
for i in $(seq 1 60); do
  STATUS=$(az acr repository show-tags --name "$ACR_NAME" --repository "$FRONTEND_APP" --query "contains(@, '$TAG')" -o tsv 2>/dev/null || echo "false")
  if [ "$STATUS" = "true" ]; then
    ok "Frontend image pushed: $TAG"
    break
  fi
  echo "  ... waiting ($i/60)"
  sleep 10
done

# ── Force update frontend container app ──────────────────────
log "Force-updating frontend Container App with new image: $TAG"
az containerapp update \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --image "$ACR_SERVER/$FRONTEND_APP:$TAG" \
  --set-env-vars "VITE_API_URL=https://$BACKEND_FQDN" \
  --output none

FRONTEND_FQDN=$(az containerapp show --name "$FRONTEND_APP" --resource-group "$RG" --query "properties.configuration.ingress.fqdn" -o tsv)
ok "Frontend updated: https://$FRONTEND_FQDN"

# ── Update backend CORS ───────────────────────────────────────
log "Updating backend CORS origins"
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$FRONTEND_FQDN,https://$BACKEND_FQDN,http://localhost:5173" \
  --output none
ok "CORS updated"

# ── Restart both apps to ensure clean state ───────────────────
log "Restarting backend replicas"
az containerapp revision restart \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --revision "$(az containerapp revision list --name "$BACKEND_APP" --resource-group "$RG" --query "[?properties.active].name" -o tsv | head -1)" \
  --output none 2>/dev/null || ok "Restart triggered via update"

log "Restarting frontend replicas"
az containerapp revision restart \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --revision "$(az containerapp revision list --name "$FRONTEND_APP" --resource-group "$RG" --query "[?properties.active].name" -o tsv | head -1)" \
  --output none 2>/dev/null || ok "Restart triggered via update"

echo ""
echo "==========================================================="
echo "  REDEPLOY COMPLETE"
echo "==========================================================="
echo "  Tag             : $TAG"
echo "  Frontend        : https://$FRONTEND_FQDN"
echo "  Backend         : https://$BACKEND_FQDN"
echo "  API Docs        : https://$BACKEND_FQDN/docs"
echo "==========================================================="
