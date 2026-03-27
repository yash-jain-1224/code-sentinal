#!/usr/bin/env bash
# ============================================================
# run_local.sh — Start backend (port 8000) + frontend (port 5173)
# ============================================================
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"

cleanup() {
  echo -e "\n\033[1;33mShutting down...\033[0m"
  kill "$BE_PID" "$FE_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# ── Backend ──────────────────────────────────────────────────
echo -e "\033[1;36m▶ Starting backend on http://localhost:8000\033[0m"
cd "$ROOT/backend"
if [ ! -d ".venv" ]; then
  echo "  Creating venv..."
  python3 -m venv .venv
  .venv/bin/pip install -r requirements.txt -q
fi
.venv/bin/uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 &
BE_PID=$!
echo -e "\033[1;32m✔ Backend PID=$BE_PID\033[0m"

# ── Frontend ─────────────────────────────────────────────────
echo -e "\033[1;36m▶ Starting frontend on http://localhost:5173\033[0m"
cd "$ROOT/frontend"
if [ ! -d "node_modules" ]; then
  echo "  Installing npm deps..."
  npm install -q
fi
npm run dev &
FE_PID=$!
echo -e "\033[1;32m✔ Frontend PID=$FE_PID\033[0m"

# ── Info ──────────────────────────────────────────────────────
echo ""
echo "============================================"
echo "  Frontend  : http://localhost:5173"
echo "  Backend   : http://localhost:8000"
echo "  API Docs  : http://localhost:8000/docs"
echo "  Press Ctrl+C to stop both servers"
echo "============================================"

wait
