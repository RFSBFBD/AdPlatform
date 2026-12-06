# Qarrarat scheduler Worker

The scheduled work on the API (alerts, trials, mail token, sync, prune) needs a
reliable clock. GitHub Actions `schedule` on this repository is not one: over the
life of the repo a `*/10` workflow fired about once every five hours, so the jobs
mostly did not run.

This Worker is that clock. Every five minutes its cron trigger asks GitHub to run
the **Scheduled jobs** workflow (`workflow_dispatch`). That workflow mints a
GitHub OIDC token and calls `POST /api/v1/internal/cron/run`, which accepts only a
valid OIDC token for this repository and branch. So:

- the API keeps trusting GitHub OIDC only, and no secret was added to the API host;
- the only credential here is a GitHub token that can dispatch a workflow on this
  one repository, stored as the Worker secret `GITHUB_TOKEN`;
- the token never appears in this repository or in the Worker source.

## Files

- `worker.js` — the Worker (`scheduled` handler dispatches, `fetch` handler is inert).
- `wrangler.toml` — the Worker's name, compatibility date, Workers Logs, the cron
  trigger, and `workers_dev = false` so it has no public URL.
- `deploy.sh` — deploys the Worker and the cron trigger, then stores the secret.
- `metadata.json` — kept for the raw scripts API upload; wrangler does not use it.

## Deploying

```bash
export CLOUDFLARE_API_TOKEN=...        # token with "Workers Scripts: Edit"
export CLOUDFLARE_ACCOUNT_ID=...
export GITHUB_TOKEN_FILE=/path/to/token  # file holding the GitHub token
./ops/qarrarat-cron/deploy.sh
```

Expected output: `Deployed qarrarat-cron triggers` with `schedule: */5 * * * *`, then
`Success! Uploaded secret GITHUB_TOKEN`.

The Cloudflare token used for Pages deploys cannot do this: it is scoped to
Pages, and `PUT .../workers/scripts/...` answers `403 No access to the specified
resource`. A separate token with Workers Scripts: Edit is required.

## The GitHub token

Recommended: a fine-grained personal access token, this repository only, with

- **Actions: Read and write** (required, to dispatch the workflow)
- **Metadata: Read** (implicit)

Nothing else. Do not reuse the repository push token here: that one can change
code, and this Worker only needs to start a workflow.

## Checking it works

1. A run of **Scheduled jobs** appears with event `workflow_dispatch` within about
   five minutes of the deploy, then roughly every five minutes.
2. In the GitHub Actions UI, that run's jobs show `exit=0` and the job summaries.
3. Worker logs: Cloudflare dashboard → Workers & Pages → `qarrarat-cron` → Logs.
   Each run logs one line: `{"event":"cron.dispatch.ok","attempt":1,...}`.

## When it fails

A failed dispatch is never silent. The Worker logs
`{"event":"cron.dispatch.failed","error":"HTTP 401 ..."}` at error level, marks
the invocation as failed (visible in the Worker's metrics and Logs), and throws.
It retries once after three seconds, and does not retry at all on `401`, `403`,
`404` or `422`, because those mean the token or the workflow is wrong and a retry
would only burn rate limit.

A `401`/`403` here means the GitHub token expired or lost the Actions permission:
replace the secret with
`deploy.sh`'s secret step, or
`wrangler secret put GITHUB_TOKEN --name qarrarat-cron`.

## Removing it

Delete the Worker in the dashboard, or
`DELETE /accounts/{account_id}/workers/scripts/qarrarat-cron`. The API keeps
working either way: without a dispatcher, the jobs simply do not run on schedule.
