#!/usr/bin/env bash
ROOT="$(cd "$(dirname "$0")" && pwd)"

# Kill anything on these ports
lsof -ti:8000 | xargs kill -9 2>/dev/null || true
lsof -ti:5173 | xargs kill -9 2>/dev/null || true
sleep 1

# Start backend
cd "$ROOT/backend"
nohup .venv/bin/python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 > /tmp/backend.log 2>&1 &
echo $! > /tmp/backend.pid
echo "Backend PID=$(cat /tmp/backend.pid)"

# Start frontend
cd "$ROOT/frontend"
nohup npm run dev > /tmp/frontend.log 2>&1 &
echo $! > /tmp/frontend.pid
echo "Frontend PID=$(cat /tmp/frontend.pid)"

# Wait and verify
sleep 6
echo ""
echo "=== Backend log (last 5 lines) ==="
tail -5 /tmp/backend.log
echo ""
echo "=== Frontend log (last 5 lines) ==="
tail -5 /tmp/frontend.log
echo ""
echo "Checking ports..."
lsof -i :8000 | grep LISTEN && echo "Backend: OK on :8000" || echo "Backend: NOT listening"
lsof -i :5173 | grep LISTEN && echo "Frontend: OK on :5173" || echo "Frontend: NOT listening"
echo ""
echo "============================================"
echo "  Frontend  : http://localhost:5173"
echo "  Backend   : http://localhost:8000"
echo "  API Docs  : http://localhost:8000/docs"
echo "  Logs      : tail -f /tmp/backend.log"
echo "              tail -f /tmp/frontend.log"
echo "  Stop      : bash stop_local.sh"
echo "============================================"
