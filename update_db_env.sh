#!/usr/bin/env bash
set -euo pipefail

DB_URL='postgresql+asyncpg://citus:CodeAnalysis%402026!@c-codeanalysis-pgcluster.443vnl65ckairg.postgres.cosmos.azure.com:5432/citus?ssl=require'

echo "==> Updating Container App DATABASE_URL..."
az containerapp update \
  --name codeanalysis-backend \
  --resource-group Yash-RG \
  --set-env-vars "DATABASE_URL=${DB_URL}" \
  --query "properties.latestRevisionName" -o tsv

echo "==> Done! Container App updated."
