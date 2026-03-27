#!/usr/bin/env bash
# ============================================================
# deploy.sh — Full deployment to Azure (Yash-RG, IT Infra-55)
# ============================================================
set -euo pipefail

# ── Config ──────────────────────────────────────────────────
SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
LOCATION="eastus2"
ACR_NAME="yashrg2212acr"
ACR_SERVER="${ACR_NAME}.azurecr.io"
APP_ENV_NAME="codeanalysis-env"
BACKEND_APP="codeanalysis-backend"
FRONTEND_APP="codeanalysis-frontend"
STORAGE_ACCOUNT="codeanalysisstorage"
OPENAI_NAME="codeanalysis-oai"
OPENAI_LOCATION="eastus2"          # Region confirmed to have gpt-5.3-chat
OPENAI_MODEL_NAME="gpt-5.3-chat"
OPENAI_MODEL_VERSION="2026-03-03"
OPENAI_DEPLOYMENT_NAME="gpt-5-3-chat"
LOG_WS="codeanalysis-logs"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_ROOT="$SCRIPT_DIR"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }
err() { echo -e "\033[1;31m✘ $*\033[0m"; exit 1; }

# ── 1. Subscription ─────────────────────────────────────────
log "Setting subscription: IT Infra-55"
az account set --subscription "$SUBSCRIPTION"
ok "Subscription set"

# ── 2. ACR credentials ──────────────────────────────────────
log "Fetching ACR credentials"
ACR_USER=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "username" -o tsv)
ACR_PASS=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "passwords[0].value" -o tsv)
ok "ACR creds fetched"

# ── 3. Build & push backend ──────────────────────────────────
log "Building backend image → $ACR_SERVER/$BACKEND_APP:latest"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$BACKEND_APP:latest" \
  --file "$REPO_ROOT/backend/Dockerfile" \
  "$REPO_ROOT/backend"
ok "Backend image pushed"

# ── 4. Build & push frontend ─────────────────────────────────
log "Building frontend image → $ACR_SERVER/$FRONTEND_APP:latest"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$FRONTEND_APP:latest" \
  --file "$REPO_ROOT/frontend/Dockerfile" \
  "$REPO_ROOT/frontend"
ok "Frontend image pushed"

# ── 5. Storage Account ───────────────────────────────────────
log "Creating Storage Account: $STORAGE_ACCOUNT"
STORAGE_ACCOUNT="codeanalysisstorage"
az storage account create \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --https-only true \
  --output none 2>/dev/null || ok "Storage account already exists"

STORAGE_CONN=$(az storage account show-connection-string \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG" \
  --query connectionString -o tsv)

az storage container create --name "uploads"  --connection-string "$STORAGE_CONN" --output none 2>/dev/null || true
az storage container create --name "reports"  --connection-string "$STORAGE_CONN" --output none 2>/dev/null || true
ok "Storage containers: uploads, reports"

# ── 6. Azure OpenAI ─────────────────────────────────────────
log "Checking for existing OpenAI resource: $OPENAI_NAME"
EXISTING_OAI_LOCATION=$(az cognitiveservices account show \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "location" -o tsv 2>/dev/null || echo "")

if [ -n "$EXISTING_OAI_LOCATION" ] && [ "$EXISTING_OAI_LOCATION" != "$OPENAI_LOCATION" ]; then
  log "Existing OpenAI resource found in '$EXISTING_OAI_LOCATION' (target: '$OPENAI_LOCATION'). Deleting..."
  az cognitiveservices account delete \
    --name "$OPENAI_NAME" \
    --resource-group "$RG" \
    --yes \
    --output none 2>/dev/null || true
  log "Waiting for deletion to complete..."
  sleep 30
  # Purge if soft-deleted
  az cognitiveservices account purge \
    --name "$OPENAI_NAME" \
    --resource-group "$RG" \
    --location "$EXISTING_OAI_LOCATION" \
    --output none 2>/dev/null || true
  sleep 10
  ok "Old OpenAI resource deleted and purged"
fi

log "Creating Azure OpenAI in $OPENAI_LOCATION: $OPENAI_NAME (model: $OPENAI_MODEL_NAME $OPENAI_MODEL_VERSION)"
az cognitiveservices account create \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --location "$OPENAI_LOCATION" \
  --kind OpenAI \
  --sku S0 \
  --yes \
  --output none 2>/dev/null || ok "OpenAI account already exists"

# Deploy latest model: gpt-5.3-chat (2026-03-03) — best available in eastus2
log "Deploying model: $OPENAI_MODEL_NAME @ $OPENAI_MODEL_VERSION as '$OPENAI_DEPLOYMENT_NAME'"
az cognitiveservices account deployment create \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --deployment-name "$OPENAI_DEPLOYMENT_NAME" \
  --model-name "$OPENAI_MODEL_NAME" \
  --model-version "$OPENAI_MODEL_VERSION" \
  --model-format OpenAI \
  --sku-capacity 10 \
  --sku-name GlobalStandard \
  --output none 2>/dev/null || ok "Model deployment may already exist"

OPENAI_ENDPOINT=$(az cognitiveservices account show \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "properties.endpoint" -o tsv)

OPENAI_KEY=$(az cognitiveservices account keys list \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "key1" -o tsv)
ok "Azure OpenAI ready: $OPENAI_ENDPOINT  [model: $OPENAI_MODEL_NAME $OPENAI_MODEL_VERSION]"

# ── 7. Log Analytics Workspace ───────────────────────────────
log "Creating Log Analytics workspace"
az monitor log-analytics workspace create \
  --resource-group "$RG" \
  --workspace-name "$LOG_WS" \
  --location "$LOCATION" \
  --output none 2>/dev/null || ok "Log Analytics workspace already exists"

LOG_WS_ID=$(az monitor log-analytics workspace show \
  --resource-group "$RG" \
  --workspace-name "$LOG_WS" \
  --query customerId -o tsv)

LOG_WS_KEY=$(az monitor log-analytics workspace get-shared-keys \
  --resource-group "$RG" \
  --workspace-name "$LOG_WS" \
  --query primarySharedKey -o tsv)
ok "Log Analytics workspace ready"

# ── 8. Container Apps Environment ────────────────────────────
log "Creating Container Apps Environment: $APP_ENV_NAME"
az containerapp env create \
  --name "$APP_ENV_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --logs-workspace-id "$LOG_WS_ID" \
  --logs-workspace-key "$LOG_WS_KEY" \
  --output none 2>/dev/null || ok "Container Apps environment already exists"
ok "Container Apps environment ready"

# App secret key
APP_SECRET="$(openssl rand -hex 32)"

# ── 9. Deploy Backend Container App ──────────────────────────
log "Deploying backend Container App: $BACKEND_APP"
az containerapp create \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --environment "$APP_ENV_NAME" \
  --image "$ACR_SERVER/$BACKEND_APP:latest" \
  --registry-server "$ACR_SERVER" \
  --registry-username "$ACR_USER" \
  --registry-password "$ACR_PASS" \
  --target-port 8000 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 3 \
  --cpu 1.0 \
  --memory 2.0Gi \
  --env-vars \
    "APP_ENV=production" \
    "APP_SECRET_KEY=$APP_SECRET" \
    "DATABASE_URL=sqlite+aiosqlite:///./data/code_analysis.db" \
    "AZURE_STORAGE_CONNECTION_STRING=$STORAGE_CONN" \
    "AZURE_STORAGE_CONTAINER_UPLOADS=uploads" \
    "AZURE_STORAGE_CONTAINER_REPORTS=reports" \
    "LLM_API_BASE_URL=${OPENAI_ENDPOINT}openai" \
    "LLM_API_KEY=$OPENAI_KEY" \
    "LLM_MODEL_NAME=$OPENAI_DEPLOYMENT_NAME" \
    "LLM_MAX_TOKENS=4096" \
    "LLM_TEMPERATURE=0.1" \
    "MAX_UPLOAD_SIZE_MB=2048" \
  --output none

BACKEND_URL=$(az containerapp show \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

ok "Backend live: https://$BACKEND_URL"

# Update backend CORS with its own URL (for cross-origin)
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$BACKEND_URL,http://localhost:5173" \
  --output none

# ── 10. Deploy Frontend Container App ────────────────────────
log "Deploying frontend Container App: $FRONTEND_APP"
az containerapp create \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --environment "$APP_ENV_NAME" \
  --image "$ACR_SERVER/$FRONTEND_APP:latest" \
  --registry-server "$ACR_SERVER" \
  --registry-username "$ACR_USER" \
  --registry-password "$ACR_PASS" \
  --target-port 80 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 2 \
  --cpu 0.5 \
  --memory 1.0Gi \
  --env-vars "VITE_API_URL=https://$BACKEND_URL" \
  --output none

FRONTEND_URL=$(az containerapp show \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

ok "Frontend live: https://$FRONTEND_URL"

# Update backend CORS to include frontend URL
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$FRONTEND_URL,https://$BACKEND_URL,http://localhost:5173" \
  --output none

# ── 11. Summary ──────────────────────────────────────────────
echo ""
echo "==========================================================="
echo "  DEPLOYMENT COMPLETE - Yash-RG / IT Infra-55"
echo "==========================================================="
echo "  Frontend URL    : https://$FRONTEND_URL"
echo "  Backend URL     : https://$BACKEND_URL"
echo "  API Docs        : https://$BACKEND_URL/docs"  echo "  Azure OpenAI    : $OPENAI_ENDPOINT"
  echo "  OpenAI Model    : $OPENAI_MODEL_NAME $OPENAI_MODEL_VERSION (deployment: $OPENAI_DEPLOYMENT_NAME)"
  echo "  OpenAI Region   : $OPENAI_LOCATION"
echo "  ACR             : $ACR_SERVER"
echo "  Storage Account : $STORAGE_ACCOUNT"
echo "  Resource Group  : $RG"
echo "  Subscription    : IT Infra-55 ($SUBSCRIPTION)"
echo "==========================================================="
