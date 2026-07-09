#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "${SCRIPT_DIR}/deploy-env.sh"

if [ ! -f dist/index.html ]; then
  echo "dist/ is missing. Run npm run build first." >&2
  exit 1
fi

echo "Uploading frontend assets to ${DEPLOY_HOST}:${REMOTE_ROOT}/"
scp -r dist/* "${DEPLOY_HOST}:${REMOTE_ROOT}/"

echo "Frontend deployed."
