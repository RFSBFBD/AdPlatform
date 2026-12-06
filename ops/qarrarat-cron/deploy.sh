#!/usr/bin/env bash
#
# Deploy the Qarrarat scheduler Worker and its cron trigger.
#
# Needs, in the environment:
#   CLOUDFLARE_API_TOKEN  API token with "Workers Scripts: Edit" on the account
#   CLOUDFLARE_ACCOUNT_ID the account that owns the qarrarat Pages project
#   GITHUB_TOKEN_FILE     path to a file holding a GitHub token that may dispatch
#                         workflows on RFSBFBD/AdPlatform (Actions: read and write)
#
# The GitHub token is uploaded as the Worker secret GITHUB_TOKEN and the local file
# is never printed. Nothing is written into the repository.

set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?missing CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?missing CLOUDFLARE_ACCOUNT_ID}"
: "${GITHUB_TOKEN_FILE:?missing GITHUB_TOKEN_FILE}"

SCRIPT=qarrarat-cron
API="https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/workers/scripts/${SCRIPT}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

say() { printf '%s\n' "$*"; }

# 1. Upload the Worker module.
code=$(curl -s -o "$TMP/upload.json" -w '%{http_code}' -X PUT \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
  -F "metadata=@${DIR}/metadata.json;type=application/json" \
  -F "worker.js=@${DIR}/worker.js;type=application/javascript+module" \
  "$API")
say "upload http=${code}"
if [ "$code" != "200" ]; then
  cat "$TMP/upload.json"; say "upload failed"; exit 1
fi

# 2. Store the GitHub token as a secret. Read from the file, never from argv.
code=$(curl -s -o "$TMP/secret.json" -w '%{http_code}' -X PUT \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
  -F "name=GITHUB_TOKEN" \
  -F "type=secret_text" \
  -F "text=<${GITHUB_TOKEN_FILE}" \
  "${API}/secrets")
say "secret http=${code}"
if [ "$code" != "200" ]; then
  cat "$TMP/secret.json"; say "secret upload failed"; exit 1
fi

# 3. Cron trigger: every five minutes.
code=$(curl -s -o "$TMP/sched.json" -w '%{http_code}' -X PUT \
  -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
  -H "content-type: application/json" \
  --data '{"crons":["*/5 * * * *"]}' \
  "${API}/schedules")
say "schedule http=${code}"
if [ "$code" != "200" ]; then
  cat "$TMP/sched.json"; say "schedule failed"; exit 1
fi
cat "$TMP/sched.json"; say ""
say "deployed ${SCRIPT}"
