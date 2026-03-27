#!/bin/sh
# Replace BACKEND_URL placeholder in nginx.conf with the real value at startup.
# Falls back to localhost for docker-compose / local dev.
BACKEND="${BACKEND_URL:-http://localhost:8000}"

echo "Starting frontend — proxying /api and /ws to: $BACKEND"

# Substitute placeholder in the nginx config
sed -i "s|BACKEND_URL|${BACKEND}|g" /etc/nginx/conf.d/default.conf

# Hand off to nginx
exec nginx -g "daemon off;"
