#!/usr/bin/env bash
set -euo pipefail

RG="Yash-RG"
LOCATION="eastus2"
CLUSTER="codeanalysis-pgcluster"
DB="codeanalysisdb"
ADMIN_PASS="CodeAnalysis@2026!"

echo "==> Provisioning Cosmos DB for PostgreSQL cluster: $CLUSTER in $LOCATION"
az cosmosdb postgres cluster create \
  --name "$CLUSTER" \
  --resource-group "$RG" \
  --location "$LOCATION" \
  --administrator-login-password "$ADMIN_PASS" \
  --coordinator-v-cores 2 \
  --coordinator-server-edition "BurstableGeneralPurpose" \
  --coordinator-storage-quota-in-mb 32768 \
  --node-count 0 \
  --coord-public-ip-access true \
  -o none

echo "==> Opening firewall: allow all (local dev + Azure)"
az cosmosdb postgres firewall-rule create \
  --cluster-name "$CLUSTER" \
  --resource-group "$RG" \
  --name AllowAll \
  --start-ip-address 0.0.0.0 \
  --end-ip-address 255.255.255.255 \
  -o none

FQDN=$(az cosmosdb postgres cluster show \
  --name "$CLUSTER" \
  --resource-group "$RG" \
  --query "properties.serverNames[0].fullyQualifiedDomainName" -o tsv)

echo ""
echo "==> Done!"
echo "PostgreSQL FQDN : $FQDN"
echo "Admin user      : citus"
echo "Database        : citus  (default, use as-is or create $DB)"
echo ""
echo "Add this to backend/.env:"
echo "DATABASE_URL=postgresql+asyncpg://citus:${ADMIN_PASS}@${FQDN}:5432/citus?ssl=require"
