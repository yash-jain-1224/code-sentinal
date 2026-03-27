#!/usr/bin/env bash
# ============================================================
# deploy_openai_and_update.sh
# Deploys gpt-5.3-chat on existing OpenAI resource (eastus2)
# and updates container apps with correct env vars
# ============================================================
set -euo pipefail

SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
ACR_NAME="yashrg2212acr"
ACR_SERVER="${ACR_NAME}.azurecr.io"
BACKEND_APP="codeanalysis-backend"
FRONTEND_APP="codeanalysis-frontend"
STORAGE_ACCOUNT="codeanalysisstorage"
OPENAI_NAME="codeanalysis-oai"
OPENAI_MODEL_NAME="gpt-5.3-chat"
OPENAI_MODEL_VERSION="2026-03-03"
OPENAI_DEPLOYMENT_NAME="gpt-5-3-chat"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }
err() { echo -e "\033[1;31m✘ $*\033[0m" >&2; exit 1; }

# ── 1. Set subscription ─────────────────────────────────────
log "Setting subscription"
az account set --subscription "$SUBSCRIPTION"
ok "Subscription: IT Infra-55"

# ── 2. Deploy gpt-5.3-chat model ────────────────────────────
log "Deploying model: $OPENAI_MODEL_NAME ($OPENAI_MODEL_VERSION) → deployment name: $OPENAI_DEPLOYMENT_NAME"

# Delete old deployment if a different one exists
EXISTING=$(az cognitiveservices account deployment list \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "[].name" -o tsv 2>/dev/null || echo "")

if [ -n "$EXISTING" ]; then
  for dep in $EXISTING; do
    if [ "$dep" != "$OPENAI_DEPLOYMENT_NAME" ]; then
      log "Removing old deployment: $dep"
      az cognitiveservices account deployment delete \
        --name "$OPENAI_NAME" \
        --resource-group "$RG" \
        --deployment-name "$dep" \
        --yes \
        --output none 2>/dev/null || true
      ok "Deleted old deployment: $dep"
    fi
  done
fi

# Create the gpt-5.3-chat deployment
az cognitiveservices account deployment create \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --deployment-name "$OPENAI_DEPLOYMENT_NAME" \
  --model-name "$OPENAI_MODEL_NAME" \
  --model-version "$OPENAI_MODEL_VERSION" \
  --model-format OpenAI \
  --sku-capacity 10 \
  --sku-name GlobalStandard \
  --output none 2>/dev/null || ok "Deployment '$OPENAI_DEPLOYMENT_NAME' already exists"

ok "Model deployed: $OPENAI_MODEL_NAME $OPENAI_MODEL_VERSION"

# ── 3. Fetch resource info ───────────────────────────────────
log "Fetching OpenAI endpoint and key"
OPENAI_ENDPOINT=$(az cognitiveservices account show \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "properties.endpoint" -o tsv)
OPENAI_KEY=$(az cognitiveservices account keys list \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "key1" -o tsv)
ok "OpenAI endpoint: $OPENAI_ENDPOINT"

log "Fetching Storage connection string"
STORAGE_CONN=$(az storage account show-connection-string \
  --name "$STORAGE_ACCOUNT" \
  --resource-group "$RG" \
  --query connectionString -o tsv)
ok "Storage connection string fetched"

log "Fetching ACR credentials"
ACR_USER=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "username" -o tsv)
ACR_PASS=$(az acr credential show --name "$ACR_NAME" --resource-group "$RG" --query "passwords[0].value" -o tsv)
ok "ACR credentials fetched"

# ── 4. Update backend container app ─────────────────────────
log "Updating backend container app with new env vars"
APP_SECRET="$(openssl rand -hex 32)"

az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars \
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

BACKEND_FQDN=$(az containerapp show \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

# Update CORS with live URLs
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$BACKEND_FQDN,http://localhost:5173" \
  --output none
ok "Backend updated: https://$BACKEND_FQDN"

# ── 5. Update frontend container app ────────────────────────
log "Updating frontend container app"
FRONTEND_FQDN=$(az containerapp show \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

az containerapp update \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "VITE_API_URL=https://$BACKEND_FQDN" \
  --output none

# Update backend CORS to also include frontend URL
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$FRONTEND_FQDN,https://$BACKEND_FQDN,http://localhost:5173" \
  --output none
ok "Frontend updated: https://$FRONTEND_FQDN"

# ── 6. Verify model deployment ───────────────────────────────
log "Verifying model deployment status"
az cognitiveservices account deployment show \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --deployment-name "$OPENAI_DEPLOYMENT_NAME" \
  --query "{name:name, model:properties.model.name, version:properties.model.version, status:properties.provisioningState}" \
  -o table 2>&1

# ── 7. Summary ───────────────────────────────────────────────
echo ""
echo "============================================================"
echo "  DEPLOYMENT COMPLETE — Yash-RG / IT Infra-55"
echo "============================================================"
echo "  Frontend URL    : https://$FRONTEND_FQDN"
echo "  Backend URL     : https://$BACKEND_FQDN"
echo "  API Docs        : https://$BACKEND_FQDN/docs"
echo "  OpenAI Endpoint : $OPENAI_ENDPOINT"
echo "  OpenAI Model    : $OPENAI_MODEL_NAME  $OPENAI_MODEL_VERSION"
echo "  Deployment Name : $OPENAI_DEPLOYMENT_NAME"
echo "  OpenAI Region   : eastus2"
echo "  ACR             : $ACR_SERVER"
echo "  Storage Account : $STORAGE_ACCOUNT"
echo "  Resource Group  : $RG"
echo "  Subscription    : IT Infra-55 ($SUBSCRIPTION)"
echo "============================================================"
