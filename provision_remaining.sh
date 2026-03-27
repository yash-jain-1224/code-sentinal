#!/usr/bin/env bash
# =============================================================
# provision_remaining.sh
# Creates Cosmos DB, Service Bus, App Insights and updates .env
# =============================================================
set -euo pipefail

SUBSCRIPTION="40d1d403-e9ac-4afe-97ee-caad6e58f8fc"
RG="Yash-RG"
LOCATION="eastus2"
SB_NAMESPACE="codeanalysis-bus"
SB_QUEUE="analysis-jobs"
COSMOS_ACCOUNT="codeanalysis-cosmos"
COSMOS_DB="codeanalysis"
APPINSIGHTS_NAME="codeanalysis-insights"
LOG_WS="codeanalysis-logs"
ENV_FILE="$(dirname "$0")/backend/.env"

log() { echo -e "\n\033[1;36m▶ $*\033[0m"; }
ok()  { echo -e "\033[1;32m✔ $*\033[0m"; }

az account set --subscription "$SUBSCRIPTION"

# ── 1. Service Bus ────────────────────────────────────────────
log "Service Bus namespace: $SB_NAMESPACE"
az servicebus namespace create \
  --name "$SB_NAMESPACE" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --sku Standard \
  --output none 2>/dev/null || ok "Namespace already exists"

log "Service Bus queue: $SB_QUEUE"
az servicebus queue create \
  --name "$SB_QUEUE" \
  --namespace-name "$SB_NAMESPACE" \
  --resource-group "$RG" \
  --output none 2>/dev/null || ok "Queue already exists"

SB_CONN=$(az servicebus namespace authorization-rule keys list \
  --namespace-name "$SB_NAMESPACE" \
  --resource-group "$RG" \
  --name RootManageSharedAccessKey \
  --query "primaryConnectionString" -o tsv)
ok "Service Bus ready: $SB_CONN"

# ── 2. Cosmos DB ──────────────────────────────────────────────
log "Cosmos DB account: $COSMOS_ACCOUNT (this takes ~3-5 min)"
az cosmosdb create \
  --name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --locations regionName="$LOCATION" failoverPriority=0 \
  --kind GlobalDocumentDB \
  --default-consistency-level Session \
  --output none 2>/dev/null || ok "Cosmos DB already exists"

log "Creating Cosmos DB database: $COSMOS_DB"
az cosmosdb sql database create \
  --account-name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --name "$COSMOS_DB" \
  --output none 2>/dev/null || ok "Database already exists"

COSMOS_ENDPOINT=$(az cosmosdb show \
  --name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --query "documentEndpoint" -o tsv)

COSMOS_KEY=$(az cosmosdb keys list \
  --name "$COSMOS_ACCOUNT" \
  --resource-group "$RG" \
  --query "primaryMasterKey" -o tsv)
ok "Cosmos DB ready: $COSMOS_ENDPOINT"

# ── 3. Application Insights ───────────────────────────────────
log "Application Insights: $APPINSIGHTS_NAME"
LOG_WS_ID=$(az monitor log-analytics workspace show \
  --resource-group "$RG" \
  --workspace-name "$LOG_WS" \
  --query id -o tsv)

az monitor app-insights component create \
  --app "$APPINSIGHTS_NAME" \
  --location "$LOCATION" \
  --resource-group "$RG" \
  --application-type web \
  --workspace "$LOG_WS_ID" \
  --output none 2>/dev/null || ok "App Insights already exists"

APPINSIGHTS_KEY=$(az monitor app-insights component show \
  --app "$APPINSIGHTS_NAME" \
  --resource-group "$RG" \
  --query "instrumentationKey" -o tsv)

APPINSIGHTS_CONN=$(az monitor app-insights component show \
  --app "$APPINSIGHTS_NAME" \
  --resource-group "$RG" \
  --query "connectionString" -o tsv)
ok "App Insights ready, key: $APPINSIGHTS_KEY"

# ── 4. Update backend/.env ────────────────────────────────────
log "Updating $ENV_FILE"

# Service Bus
sed -i '' "s|^AZURE_SERVICEBUS_CONNECTION_STRING=.*|AZURE_SERVICEBUS_CONNECTION_STRING=${SB_CONN}|" "$ENV_FILE"
sed -i '' "s|^AZURE_SERVICEBUS_QUEUE_NAME=.*|AZURE_SERVICEBUS_QUEUE_NAME=${SB_QUEUE}|" "$ENV_FILE"

# Cosmos DB
sed -i '' "s|^AZURE_COSMOS_ENDPOINT=.*|AZURE_COSMOS_ENDPOINT=${COSMOS_ENDPOINT}|" "$ENV_FILE"
sed -i '' "s|^AZURE_COSMOS_KEY=.*|AZURE_COSMOS_KEY=${COSMOS_KEY}|" "$ENV_FILE"
sed -i '' "s|^AZURE_COSMOS_DATABASE=.*|AZURE_COSMOS_DATABASE=${COSMOS_DB}|" "$ENV_FILE"

# App Insights
sed -i '' "s|^APPINSIGHTS_INSTRUMENTATIONKEY=.*|APPINSIGHTS_INSTRUMENTATIONKEY=${APPINSIGHTS_KEY}|" "$ENV_FILE"

# Add APPINSIGHTS_CONNECTION_STRING if not present
if ! grep -q "^APPINSIGHTS_CONNECTION_STRING=" "$ENV_FILE"; then
  echo "APPINSIGHTS_CONNECTION_STRING=${APPINSIGHTS_CONN}" >> "$ENV_FILE"
else
  sed -i '' "s|^APPINSIGHTS_CONNECTION_STRING=.*|APPINSIGHTS_CONNECTION_STRING=${APPINSIGHTS_CONN}|" "$ENV_FILE"
fi

ok "backend/.env updated"

# ── 5. Update container app env vars ─────────────────────────
log "Updating backend container app with new env vars"
az containerapp update \
  --name codeanalysis-backend \
  --resource-group "$RG" \
  --set-env-vars \
    "AZURE_SERVICEBUS_CONNECTION_STRING=$SB_CONN" \
    "AZURE_SERVICEBUS_QUEUE_NAME=$SB_QUEUE" \
    "AZURE_COSMOS_ENDPOINT=$COSMOS_ENDPOINT" \
    "AZURE_COSMOS_KEY=$COSMOS_KEY" \
    "AZURE_COSMOS_DATABASE=$COSMOS_DB" \
    "APPINSIGHTS_INSTRUMENTATIONKEY=$APPINSIGHTS_KEY" \
    "APPINSIGHTS_CONNECTION_STRING=$APPINSIGHTS_CONN" \
  --output none
ok "Container app env vars updated"

# ── 6. Summary ────────────────────────────────────────────────
echo ""
echo "============================================================"
echo "  AZURE RESOURCES READY — Yash-RG / IT Infra-55"
echo "============================================================"
echo "  Service Bus NS  : codeanalysis-bus.servicebus.windows.net"
echo "  Service Bus Q   : $SB_QUEUE"
echo "  Cosmos DB       : $COSMOS_ENDPOINT"
echo "  Cosmos DB Name  : $COSMOS_DB"
echo "  App Insights    : $APPINSIGHTS_NAME"
echo "  Instr. Key      : $APPINSIGHTS_KEY"
echo "  .env updated    : $ENV_FILE"
echo "============================================================"
