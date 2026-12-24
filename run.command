#!/bin/bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
ENV_FILE="$BACKEND_DIR/.env"
BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  trap - EXIT INT TERM
  for process_id in "$BACKEND_PID" "$FRONTEND_PID"; do
    if [ -n "$process_id" ]; then
      kill "$process_id" 2>/dev/null || true
    fi
  done
  [ -z "$BACKEND_PID" ] || wait "$BACKEND_PID" 2>/dev/null || true
  [ -z "$FRONTEND_PID" ] || wait "$FRONTEND_PID" 2>/dev/null || true
}

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Node.js and npm are required. Install Node.js 20.9 or newer, then run this launcher again."
  read -r -p "Press Return to close..."
  exit 1
fi

if [ ! -f "$ENV_FILE" ]; then
  cp "$BACKEND_DIR/.env.example" "$ENV_FILE"
  echo "A local backend/.env file has been created. Add your Supabase PostgreSQL connection strings."
  open -t "$ENV_FILE"
  read -r -p "Save backend/.env, then press Return to continue..."
fi

if ! grep -q '^DATABASE_URL=postgresql://' "$ENV_FILE" \
  || grep -Eq '\[project-ref\]|\[password\]' "$ENV_FILE"; then
  echo "backend/.env still needs a valid DATABASE_URL from Supabase or another PostgreSQL provider."
  open -t "$ENV_FILE"
  read -r -p "Save the connection strings, then press Return to retry..."
  if ! grep -q '^DATABASE_URL=postgresql://' "$ENV_FILE" \
    || grep -Eq '\[project-ref\]|\[password\]' "$ENV_FILE"; then
    echo "The PostgreSQL connection string is still missing. No services were started."
    read -r -p "Press Return to close..."
    exit 1
  fi
fi

if [ ! -d "$BACKEND_DIR/node_modules" ]; then
  echo "Installing backend dependencies..."
  npm --prefix "$BACKEND_DIR" install
fi
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "Installing frontend dependencies..."
  npm --prefix "$FRONTEND_DIR" install
fi

echo "Starting the backend; it initializes the database schema on startup..."

npm --prefix "$BACKEND_DIR" run dev &
BACKEND_PID=$!
npm --prefix "$FRONTEND_DIR" run dev &
FRONTEND_PID=$!
trap cleanup EXIT INT TERM

ready=false
for _ in {1..30}; do
  if curl --fail --silent http://localhost:4000/api/health >/dev/null \
    && curl --fail --silent http://localhost:5173/ >/dev/null; then
    ready=true
    break
  fi
  sleep 1
done

if [ "$ready" != true ]; then
  echo "The frontend or backend did not start. Check the errors above."
  read -r -p "Press Return to close..."
  exit 1
fi

open http://localhost:5173
echo "Aragon.ai is running at http://localhost:5173. Close this Terminal window to stop both apps."
wait "$BACKEND_PID"
