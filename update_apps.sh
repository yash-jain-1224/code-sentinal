#!/usr/bin/env bash
set -euo pipefail

az account set --subscription "40d1d403-e9ac-4afe-97ee-caad6e58f8fc"

OPENAI_ENDPOINT=$(az cognitiveservices account show --name codeanalysis-oai --resource-group Yash-RG --query "properties.endpoint" -o tsv)
OPENAI_KEY=$(az cognitiveservices account keys list --name codeanalysis-oai --resource-group Yash-RG --query "key1" -o tsv)
STORAGE_CONN=$(az storage account show-connection-string --name codeanalysisstorage --resource-group Yash-RG --query connectionString -o tsv)
APP_SECRET=$(openssl rand -hex 32)

echo "Updating backend..."
az containerapp update \
  --name codeanalysis-backend \
  --resource-group Yash-RG \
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

BACKEND_FQDN=$(az containerapp show --name codeanalysis-backend --resource-group Yash-RG --query "properties.configuration.ingress.fqdn" -o tsv)
echo "Backend FQDN: $BACKEND_FQDN"

echo "Updating frontend..."
az containerapp update \
  --name codeanalysis-frontend \
  --resource-group Yash-RG \
  --set-env-vars "VITE_API_URL=https://$BACKEND_FQDN" \
  --output none

FRONTEND_FQDN=$(az containerapp show --name codeanalysis-frontend --resource-group Yash-RG --query "properties.configuration.ingress.fqdn" -o tsv)
echo "Frontend FQDN: $FRONTEND_FQDN"

echo "Updating backend CORS..."
az containerapp update \
  --name codeanalysis-backend \
  --resource-group Yash-RG \
  --set-env-vars "APP_CORS_ORIGINS=https://$FRONTEND_FQDN,https://$BACKEND_FQDN,http://localhost:5173" \
  --output none

echo ""
echo "============================================================"
echo "  ALL RESOURCES DEPLOYED - Yash-RG / IT Infra-55"
echo "============================================================"
echo "  Frontend URL    : https://$FRONTEND_FQDN"
echo "  Backend URL     : https://$BACKEND_FQDN"
echo "  API Docs        : https://$BACKEND_FQDN/docs"
echo "  OpenAI Endpoint : $OPENAI_ENDPOINT"
echo "  OpenAI Model    : gpt-5.3-chat  (2026-03-03)"
echo "  Deployment Name : gpt-5-3-chat"
echo "  SKU             : GlobalStandard  |  Capacity: 10"
echo "  OpenAI Region   : eastus2"
echo "  ACR             : yashrg2212acr.azurecr.io"
echo "  Storage Account : codeanalysisstorage"
echo "  Resource Group  : Yash-RG"
echo "  Subscription    : IT Infra-55"
echo "============================================================"
