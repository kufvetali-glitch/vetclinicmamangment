#!/usr/bin/env bash
# تشغيل التطبيق على macOS و Linux — Run on macOS / Linux
set -e
cd "$(dirname "$0")"
command -v python3 >/dev/null || { echo "Python 3.11+ is required."; exit 1; }
command -v node >/dev/null || { echo "Node.js 20+ is required."; exit 1; }
if [ ! -f backend/.env ]; then
  cp backend/.env.example backend/.env
  echo "Created backend/.env - fill in the values, save, then run this file again."
  exit 0
fi
[ -x backend/.venv/bin/python ] || python3 -m venv backend/.venv
backend/.venv/bin/python -m pip install -q -r backend/requirements-local.txt
if [ ! -f frontend/dist/index.html ]; then
  (cd frontend && npx --yes yarn@1.22.22 install && npx --yes yarn@1.22.22 build)
fi
PORT="${PORT:-8001}"
echo "Open http://localhost:$PORT in your browser. Press Ctrl+C to stop."
( sleep 2; (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT") || (command -v open >/dev/null && open "http://localhost:$PORT") ) >/dev/null 2>&1 &
cd backend
exec .venv/bin/python -m uvicorn server:app --host "${HOST:-127.0.0.1}" --port "$PORT"
