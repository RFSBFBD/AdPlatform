# X connector: OAuth 2.0 setup (values to copy verbatim)

X disabled OAuth 1.0a for newly created apps and retires it on 2027-03-31
(`docs.x.com/x-ads-api/fundamentals/making-authenticated-requests`). The X adapter now uses
OAuth 2.0 authorization code with PKCE and calls the Ads API with `Authorization: Bearer`.

## 1. Callback URI (three places, one exact string)

```
https://qarrarat.pages.dev/accounts
```

X redirects the browser to this SPA page, which then calls
`GET /api/v1/integrations/oauth/x/callback` with the code and state. The provider callback is
therefore the page, not the API endpoint: X validates it against the app settings, and the API
validates the same string against its own allowlist.

1. X developer portal → the app → **User authentication settings** → Callback URI / redirect URL.
2. Render → the `qarrarat-api` service → Environment → `OAUTH_ALLOWED_REDIRECT_URIS`.
   The server compares the redirect with an exact string match against this comma-separated
   list; an empty value refuses every redirect.
3. Nothing in the front end: the SPA sends its own origin plus `/accounts` and the API refuses
   anything that is not on the allowlist.

Local Docker instead uses:

```
http://localhost:4200/accounts
```

## 2. Render environment variable

```
OAUTH_ALLOWED_REDIRECT_URIS=https://qarrarat.pages.dev/accounts
```

Add more providers to the same variable as a comma-separated list, e.g.
`https://qarrarat.pages.dev/accounts` (the SPA page is the same for every provider; the provider name travels in the state).

## 3. X app settings

- **User authentication settings**: enabled.
- **App type**: Web App (confidential client, so a client secret exists).
- **Callback URI**: the string in section 1 (more than one may be registered; the app uses this one).
- **Website URL**: `https://qarrarat.pages.dev`.
- **Ads API access**: the app must be approved for the Ads API; without it the
  `ads.read` scope is not granted and account discovery fails.

The adapter requests exactly these scopes: `ads.read offline.access`.
`ads.read` is read-only (the platform never writes to a campaign) and `offline.access` is
what makes X issue a refresh token; without it the access token dies after two hours.

## 4. Platform admin panel

Integrations → X Ads → save the app's **Client ID** and **Client Secret** (Keys and tokens →
OAuth 2.0 Keys). They are stored encrypted (`app_secret` is an encrypted cast). The Client ID
is not the API key from the OAuth 1.0a section, and the Bearer Token on that page is app-only:
neither one works for a user-context connection.

## 5. What the code does with them

- `GET /api/v1/integrations/oauth/x/redirect` builds `https://x.com/i/oauth2/authorize` with a
  random `state`, a fresh PKCE verifier and its S256 challenge.
- The verifier is stored encrypted in the cache under the state for 10 minutes and deleted the
  moment the code is exchanged, so a code can never be replayed.
- `GET /api/v1/integrations/oauth/x/callback` checks the state belongs to this tenant, exchanges
  the code at `https://api.x.com/2/oauth2/token` with HTTP Basic client authentication, then
  discovers ad accounts and their funding currency with a bearer token.
- Refresh tokens are single-use at X: every refresh writes the rotated pair back to
  `connected_ad_accounts` (`access_token`, `refresh_token`, `token_expires_at`, encrypted).
- A report request that gets HTTP 401 refreshes once and retries; an account connected with the
  old OAuth 1.0a flow (a JSON token/secret pair) is asked to reconnect once instead of failing
  silently.

## 6. Not verified live

No live X ad account has been connected in this environment. The unit and feature tests use
recorded response shapes; a first real connection is still required before the connector is
called live-tested.
