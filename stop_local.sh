#!/usr/bin/env bash
echo "Stopping local servers..."
[ -f /tmp/backend.pid ]  && kill $(cat /tmp/backend.pid)  2>/dev/null && echo "Backend stopped"  || true
[ -f /tmp/frontend.pid ] && kill $(cat /tmp/frontend.pid) 2>/dev/null && echo "Frontend stopped" || true
lsof -ti:8000 | xargs kill -9 2>/dev/null || true
lsof -ti:5173 | xargs kill -9 2>/dev/null || true
rm -f /tmp/backend.pid /tmp/frontend.pid
echo "Done."
