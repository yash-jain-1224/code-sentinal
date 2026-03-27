#!/usr/bin/env bash
# ============================================================
# deploy_update.sh — Rebuild & redeploy backend + frontend
#                    (images only — no infra changes)
# ============================================================
set -euo pipefail

SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
ACR_NAME="yashrg2212acr"
ACR_SERVER="${ACR_NAME}.azurecr.io"
BACKEND_APP="codeanalysis-backend"
FRONTEND_APP="codeanalysis-frontend"
BACKEND_URL="codeanalysis-backend.salmonpond-08e00bc6.eastus2.azurecontainerapps.io"
FRONTEND_URL="codeanalysis-frontend.salmonpond-08e00bc6.eastus2.azurecontainerapps.io"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# ── Persistent env vars always applied to the backend ────────
DATABASE_URL="postgresql+asyncpg://citus:CodeAnalysis%402026%21@c-codeanalysis-pgcluster.443vnl65ckairg.postgres.cosmos.azure.com:5432/citus?ssl=require"
AZURE_TENANT_ID="e4e34038-ea1f-4882-b6e8-ccd776459ca0"
AZURE_CLIENT_ID="ab369604-9f92-4faa-8c73-b3a803be9fe1"
AZURE_CLIENT_SECRET="gsD8Q~Baq2PEbfVehmTsS44OWF0NaAsVCMlZTbWV"

# Unique tag per deploy — forces Container Apps to pull the new image
TAG="$(date -u +%Y%m%d%H%M%S)"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }

az account set --subscription "$SUBSCRIPTION"
ok "Subscription: IT Infra-55  |  Tag: $TAG"

# ── 1. Build & push backend ──────────────────────────────────
log "Building backend → $ACR_SERVER/$BACKEND_APP:$TAG"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$BACKEND_APP:$TAG" \
  --image "$BACKEND_APP:latest" \
  --file "$SCRIPT_DIR/backend/Dockerfile" \
  --no-logs \
  "$SCRIPT_DIR/backend"
ok "Backend image pushed  ($TAG)"

# ── 2. Build & push frontend (bake VITE_API_URL into bundle) ─
log "Building frontend → $ACR_SERVER/$FRONTEND_APP:$TAG"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$FRONTEND_APP:$TAG" \
  --image "$FRONTEND_APP:latest" \
  --file "$SCRIPT_DIR/frontend/Dockerfile" \
  --build-arg "VITE_API_URL=https://$BACKEND_URL" \
  --no-logs \
  "$SCRIPT_DIR/frontend"
ok "Frontend image pushed  ($TAG)"

# ── 3. Update backend — use versioned tag + ensure correct env vars ──
log "Updating backend container app → :$TAG"
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --image "$ACR_SERVER/$BACKEND_APP:$TAG" \
  --set-env-vars \
    "DATABASE_URL=${DATABASE_URL}" \
    "AZURE_TENANT_ID=${AZURE_TENANT_ID}" \
    "AZURE_CLIENT_ID=${AZURE_CLIENT_ID}" \
    "AZURE_CLIENT_SECRET=${AZURE_CLIENT_SECRET}" \
  --output none
ok "Backend updated"

# ── 4. Update frontend — use versioned tag to force re-pull ──
log "Updating frontend container app → :$TAG"
az containerapp update \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --image "$ACR_SERVER/$FRONTEND_APP:$TAG" \
  --output none
ok "Frontend updated"

# ── 5. Verify health ─────────────────────────────────────────
log "Verifying deployments"
sleep 5
BACKEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "https://$BACKEND_URL/health")
FRONTEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "https://$FRONTEND_URL")
ok "Backend  /health → HTTP $BACKEND_STATUS"
ok "Frontend /       → HTTP $FRONTEND_STATUS"

# ── 6. Summary ───────────────────────────────────────────────
echo ""
echo "==========================================================="
echo "  UPDATE COMPLETE  (tag: $TAG)"
echo "  Frontend : https://$FRONTEND_URL"
echo "  Backend  : https://$BACKEND_URL"
echo "  API Docs : https://$BACKEND_URL/docs"
echo "==========================================================="
