/**
 * Qarrarat scheduler.
 *
 * GitHub Actions cron on this repository fires rarely and irregularly (a workflow
 * on a ten-minute schedule was seen ticking about once every five hours), so the
 * scheduled work on the API never ran on time. This Worker is a reliable clock:
 * every five
 * minutes it asks GitHub to run the "Scheduled jobs" workflow, which mints a
 * short-lived OIDC token and calls the API. The API keeps trusting only GitHub
 * OIDC, so nothing on the API side changed and no secret was added there.
 *
 * The only secret here is a GitHub token that may dispatch a workflow on this one
 * repository. It is stored as a Worker secret, never in this file or the repo.
 */

const REPO = 'RFSBFBD/AdPlatform';
const WORKFLOW = 'scheduled-jobs.yml';
const REF = 'main';
const TIMEOUT_MS = 15000;

async function dispatch(env) {
  const url = `https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;

  return fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'qarrarat-cron-worker',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: REF }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

export default {
  async scheduled(controller, env, ctx) {
    const started = Date.now();
    let lastError = null;

    // One retry only: a dispatch is cheap, but a tight retry loop against GitHub
    // is how a token gets rate-limited or flagged.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await dispatch(env);

        if (res.status === 204) {
          console.log(
            JSON.stringify({
              event: 'cron.dispatch.ok',
              attempt,
              ms: Date.now() - started,
              scheduledAt: controller.scheduledTime,
            }),
          );
          return;
        }

        const body = (await res.text()).slice(0, 200);
        lastError = `HTTP ${res.status} ${body}`;

        // 401/403/404/422 will not fix themselves on a retry; anything else might.
        if ([401, 403, 404, 422].includes(res.status)) break;
      } catch (err) {
        lastError = `${err && err.name ? err.name : 'Error'}: ${err && err.message ? err.message : 'unknown'}`;
      }

      if (attempt === 1) await new Promise((r) => setTimeout(r, 3000));
    }

    // Loud, structured, and never silent: the invocation is marked failed, the
    // error is in Workers Logs, and the message names the cause without the token.
    console.error(
      JSON.stringify({
        event: 'cron.dispatch.failed',
        error: lastError,
        ms: Date.now() - started,
        scheduledAt: controller.scheduledTime,
      }),
    );
    throw new Error(`workflow dispatch failed: ${lastError}`);
  },

  async fetch() {
    // No public surface: the Worker exists to be a clock.
    return new Response(JSON.stringify({ worker: 'qarrarat-cron', status: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  },
};
