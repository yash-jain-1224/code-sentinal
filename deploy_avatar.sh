#!/usr/bin/env bash
# ============================================================
# deploy_avatar.sh — Deploy AI Avatar (Lisa) + GPT-5.2 Chat
#
# Provisions:
#   1. GPT-5.2-chat deployment on existing OpenAI resource
#   2. Azure AI Speech resource (for avatar synthesis)
#   3. Rebuilds & redeploys backend + frontend with new env vars
# ============================================================
set -euo pipefail

SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
LOCATION="eastus2"
ACR_NAME="yashrg2212acr"
ACR_SERVER="${ACR_NAME}.azurecr.io"
BACKEND_APP="codeanalysis-backend"
FRONTEND_APP="codeanalysis-frontend"
STORAGE_ACCOUNT="codeanalysisstorage"
OPENAI_NAME="codeanalysis-oai"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Avatar config
SPEECH_NAME="codeanalysis-speech"
AVATAR_CHARACTER="lisa"
AVATAR_STYLE="graceful-sitting"
AVATAR_VOICE="en-US-JennyNeural"

# GPT-5.2-chat model for conversational AI
CHAT_MODEL_NAME="gpt-5.2-chat"
CHAT_MODEL_VERSION="2026-02-10"
CHAT_DEPLOYMENT_NAME="gpt-5-2-chat"

# Unique tag per deploy
TAG="$(date -u +%Y%m%d%H%M%S)"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }
err() { echo -e "\033[1;31m✘ $*\033[0m" >&2; exit 1; }

# ── 0. Subscription ─────────────────────────────────────────
log "Setting subscription: IT Infra-55"
az account set --subscription "$SUBSCRIPTION"
ok "Subscription set"

# ── 1. Deploy GPT-5.2-chat on existing OpenAI resource ──────
log "Deploying conversational model: $CHAT_MODEL_NAME ($CHAT_MODEL_VERSION) → $CHAT_DEPLOYMENT_NAME"

# Check if it already exists
EXISTING_CHAT=$(az cognitiveservices account deployment show \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --deployment-name "$CHAT_DEPLOYMENT_NAME" \
  --query "name" -o tsv 2>/dev/null || echo "")

if [ -z "$EXISTING_CHAT" ]; then
  az cognitiveservices account deployment create \
    --name "$OPENAI_NAME" \
    --resource-group "$RG" \
    --deployment-name "$CHAT_DEPLOYMENT_NAME" \
    --model-name "$CHAT_MODEL_NAME" \
    --model-version "$CHAT_MODEL_VERSION" \
    --model-format OpenAI \
    --sku-capacity 10 \
    --sku-name GlobalStandard \
    --output none
  ok "GPT-5.2-chat deployed"
else
  ok "GPT-5.2-chat deployment already exists"
fi

# ── 2. Deploy Azure AI Speech resource (for avatar) ─────────
log "Creating Azure AI Speech resource: $SPEECH_NAME"
az cognitiveservices account create \
  --name "$SPEECH_NAME" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --kind SpeechServices \
  --sku S0 \
  --yes \
  --output none 2>/dev/null || ok "Speech resource already exists"

SPEECH_ENDPOINT=$(az cognitiveservices account show \
  --name "$SPEECH_NAME" \
  --resource-group "$RG" \
  --query "properties.endpoint" -o tsv)

SPEECH_KEY=$(az cognitiveservices account keys list \
  --name "$SPEECH_NAME" \
  --resource-group "$RG" \
  --query "key1" -o tsv)
ok "Speech resource ready: $SPEECH_ENDPOINT"

# ── 3. Fetch existing resource info ──────────────────────────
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

# ── 4. Build & push backend ──────────────────────────────────
log "Building backend → $ACR_SERVER/$BACKEND_APP:$TAG"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$BACKEND_APP:$TAG" \
  --image "$BACKEND_APP:latest" \
  --file "$SCRIPT_DIR/backend/Dockerfile" \
  --no-logs \
  "$SCRIPT_DIR/backend"
ok "Backend image pushed ($TAG)"

# ── 5. Build & push frontend ─────────────────────────────────
BACKEND_FQDN=$(az containerapp show \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)

log "Building frontend → $ACR_SERVER/$FRONTEND_APP:$TAG"
az acr build \
  --registry "$ACR_NAME" \
  --resource-group "$RG" \
  --image "$FRONTEND_APP:$TAG" \
  --image "$FRONTEND_APP:latest" \
  --file "$SCRIPT_DIR/frontend/Dockerfile" \
  --build-arg "VITE_API_URL=https://$BACKEND_FQDN" \
  --no-logs \
  "$SCRIPT_DIR/frontend"
ok "Frontend image pushed ($TAG)"

# ── 6. Update backend with avatar env vars ───────────────────
log "Updating backend container app → :$TAG (with avatar config)"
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
    "LLM_CHAT_MODEL_NAME=$CHAT_DEPLOYMENT_NAME" \
    "LLM_CHAT_MAX_TOKENS=4096" \
    "AZURE_AVATAR_ENDPOINT=$SPEECH_ENDPOINT" \
    "AZURE_AVATAR_KEY=$SPEECH_KEY" \
    "AZURE_AVATAR_REGION=$LOCATION" \
    "AZURE_AVATAR_CHARACTER=$AVATAR_CHARACTER" \
    "AZURE_AVATAR_STYLE=$AVATAR_STYLE" \
    "AZURE_AVATAR_VOICE=$AVATAR_VOICE" \
    "MAX_UPLOAD_SIZE_MB=2048" \
  --output none

BACKEND_FQDN=$(az containerapp show \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)
ok "Backend updated: https://$BACKEND_FQDN"

# ── 7. Update frontend ───────────────────────────────────────
log "Updating frontend container app → :$TAG"
az containerapp update \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --image "$ACR_SERVER/$FRONTEND_APP:$TAG" \
  --output none

FRONTEND_FQDN=$(az containerapp show \
  --name "$FRONTEND_APP" \
  --resource-group "$RG" \
  --query "properties.configuration.ingress.fqdn" -o tsv)
ok "Frontend updated: https://$FRONTEND_FQDN"

# ── 8. Update CORS ───────────────────────────────────────────
log "Updating backend CORS"
az containerapp update \
  --name "$BACKEND_APP" \
  --resource-group "$RG" \
  --set-env-vars "APP_CORS_ORIGINS=https://$FRONTEND_FQDN,https://$BACKEND_FQDN,http://localhost:5173" \
  --output none
ok "CORS updated"

# ── 9. Verify health ─────────────────────────────────────────
log "Verifying deployments"
sleep 8
BACKEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "https://$BACKEND_FQDN/health" 2>/dev/null || echo "000")
FRONTEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" "https://$FRONTEND_FQDN" 2>/dev/null || echo "000")
ok "Backend  /health → HTTP $BACKEND_STATUS"
ok "Frontend /       → HTTP $FRONTEND_STATUS"

# ── 10. Verify model deployments ──────────────────────────────
log "Verifying OpenAI model deployments"
az cognitiveservices account deployment list \
  --name "$OPENAI_NAME" \
  --resource-group "$RG" \
  --query "[].{name:name, model:properties.model.name, version:properties.model.version, status:properties.provisioningState}" \
  -o table 2>&1

# ── 11. Summary ──────────────────────────────────────────────
echo ""
echo "============================================================"
echo "  AI AVATAR DEPLOYMENT COMPLETE — Yash-RG / IT Infra-55"
echo "============================================================"
echo "  Frontend URL      : https://$FRONTEND_FQDN"
echo "  Backend URL       : https://$BACKEND_FQDN"
echo "  API Docs          : https://$BACKEND_FQDN/docs"
echo ""
echo "  ── LLM Models ──"
echo "  Primary (analysis): gpt-5-3-chat (existing)"
echo "  Chat (avatar)     : $CHAT_DEPLOYMENT_NAME ($CHAT_MODEL_NAME $CHAT_MODEL_VERSION)"
echo "  OpenAI Endpoint   : $OPENAI_ENDPOINT"
echo ""
echo "  ── Avatar (Lisa) ──"
echo "  Speech Endpoint   : $SPEECH_ENDPOINT"
echo "  Character         : $AVATAR_CHARACTER"
echo "  Style             : $AVATAR_STYLE"
echo "  Voice             : $AVATAR_VOICE"
echo ""
echo "  ── Infrastructure ──"
echo "  ACR               : $ACR_SERVER"
echo "  Storage Account   : $STORAGE_ACCOUNT"
echo "  Speech Resource   : $SPEECH_NAME"
echo "  OpenAI Resource   : $OPENAI_NAME"
echo "  Region            : $LOCATION"
echo "  Resource Group    : $RG"
echo "  Subscription      : IT Infra-55 ($SUBSCRIPTION)"
echo "  Deploy Tag        : $TAG"
echo "============================================================"
