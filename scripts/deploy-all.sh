#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

bash "${SCRIPT_DIR}/deploy-frontend.sh"
bash "${SCRIPT_DIR}/deploy-server.sh"

echo "Deployment complete."
