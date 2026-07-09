#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/deploy-env.sh"

echo "Checking server JavaScript syntax."
for file in server/*.js server/routes/*.js; do
  node --check "$file"
done

echo "Uploading backend files to ${DEPLOY_HOST}:${REMOTE_SERVER_DIR}/"
scp -r server/*.js server/routes "${DEPLOY_HOST}:${REMOTE_SERVER_DIR}/"

echo "Restarting ${PM2_APP} and checking API health."
ssh "${DEPLOY_HOST}" "cd '${REMOTE_ROOT}' && pm2 restart '${PM2_APP}' && sleep 2 && curl -fsS '${REMOTE_API_BASE}/api/health' && curl -fsS '${REMOTE_API_BASE}/api/version' >/dev/null && curl -fsS '${REMOTE_API_BASE}/api/config' >/dev/null && curl -fsS '${PUBLIC_API_BASE}/api/version' >/dev/null && curl -fsS '${PUBLIC_API_BASE}/api/config' >/dev/null"

echo "Backend deployed."
