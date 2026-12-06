#!/usr/bin/env bash
#
# Deploy the Qarrarat scheduler Worker, its cron trigger and its GitHub secret.
#
# Needs, in the environment:
#   CLOUDFLARE_API_TOKEN  API token with "Workers Scripts: Edit" on the account
#   CLOUDFLARE_ACCOUNT_ID the account that owns the qarrarat Pages project
#   GITHUB_TOKEN_FILE     path to a file holding a GitHub token that may dispatch
#                         workflows on RFSBFBD/AdPlatform (Actions: read and write)
#
# The GitHub token is piped into `wrangler secret put` from the file and is never
# printed or passed on a command line. Nothing is written into the repository.

set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?missing CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_ACCOUNT_ID:?missing CLOUDFLARE_ACCOUNT_ID}"
: "${GITHUB_TOKEN_FILE:?missing GITHUB_TOKEN_FILE}"

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

say() { printf '%s\n' "$*"; }

# 1. The Worker and its cron trigger. The crons live in wrangler.toml, so the
#    trigger is set by the same deploy that uploads the code.
say "deploying the Worker and its cron trigger"
npx --yes wrangler@4 deploy --config wrangler.toml

# 2. The GitHub token as a Worker secret, read from the file and piped in.
say "storing the GITHUB_TOKEN secret"
npx --yes wrangler@4 secret put GITHUB_TOKEN --config wrangler.toml < "$GITHUB_TOKEN_FILE"

say "done: the Worker fires every five minutes"
