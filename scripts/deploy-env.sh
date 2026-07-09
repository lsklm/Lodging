#!/usr/bin/env bash

DEPLOY_HOST="${DEPLOY_HOST:-virt17836@217.146.69.13}"
REMOTE_ROOT="${REMOTE_ROOT:-/data05/virt17836/domeenid/www.keri.ee/hotel}"
REMOTE_SERVER_DIR="${REMOTE_SERVER_DIR:-${REMOTE_ROOT}/server}"
PM2_APP="${PM2_APP:-hotel-api}"
REMOTE_API_BASE="${REMOTE_API_BASE:-http://127.0.108.188:3000}"
PUBLIC_API_BASE="${PUBLIC_API_BASE:-https://hotel.keri.ee}"
