# Release environment guide

This is preparation for a reviewed staging deployment, not an executed deployment.
Use Node 24, the committed lockfile and `npm ci`. Frontend secrets do not exist:
every `VITE_*` value is public, compiled into browser assets. Backend/provider,
SMTP, encryption and database secrets belong only to the backend/operator store.
Never copy `.env.local`, source credentials, API exports or private backend records
into `dist` or a public artifact. No hosting/domain/budget decision is assumed.

## API and routing

`VITE_API_BASE_URL=/` is the default. Production must reverse-proxy `/api/v1/...`
to the backend while preserving that exact path. Do not append `/api/v1` to the
base value. An approved HTTP(S) API origin without credentials/query/fragment is
also supported, but a cross-origin deployment requires reviewed CORS, CSP and HTTPS
configuration. The supplied Nginx template supports the same-origin case only.
Do not publish an HTTPS frontend that calls an HTTP backend from the browser.

Vite's dev proxy targets `http://localhost:4000` for `/api/v1`; preview is not a
production API proxy. Backend health/readiness live at `/health` and `/ready`, not
under `/api/v1`. The local GET-only smoke intentionally calls the backend directly
and does not prove reverse-proxy, TLS or DNS correctness. Staging is unavailable.

The static host must return `index.html` for real SPA deep links, including seller,
admin, finance and support paths. API and missing asset paths must retain their
actual JSON/error status, never SPA HTML. HTML uses no-store; hashed assets can be
immutable. Keep prior release chunks available for existing tabs during rollout;
otherwise a new lazy route can fail after deployment. A failed import shows a
recoverable error page rather than a blank screen. Full reload clears memory-only
credentials and prepared operation keys, so inspect uncertain outcomes first.

## Reviewed templates and remaining verification

`deploy/nginx.conf.example` and `deploy/security-headers.conf` are reviewable
same-origin templates with placeholder host/certificate/release paths. They were
not installed, reloaded or syntax-tested against a target Nginx binary. The chosen
operator must validate `nginx -t`, certificate renewal, request limits, MIME types,
SPA/API split, cache headers, logs and CSP on the actual staging host. Preserve
backend no-store headers for private JSON. The frontend upload limit remains 5 MiB;
the proxy's 6m envelope does not expand backend image eligibility.

Security headers must be included again where location-level `add_header` is used;
Nginx's default inheritance does not merge those directives. CSP disallows inline
scripts, frames and objects; inline styles remain permitted for current React
style behavior. Validate this policy against approved payment navigation and
protected blob previews on staging. The frontend uses HTTP support history; the
template does not claim Socket.IO deployment or live chat acceptance.

Primary configuration references: [Nginx proxy_pass](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_pass)
and [Nginx add_header inheritance](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header).

## Memory and privacy

Access, refresh, guest basket/order credentials and unresolved operation keys stay
in memory; reload requires sign-in and ends guest credentials. Server-owned
customer baskets survive reauthentication. No role is granted by hiding a menu:
backend current authorization remains decisive. Do not log browser storage,
authorization headers, callback/unsubscribe/reset tokens or private API bodies.
Keep frontend access logs free of query strings and Referer. Backend diagnostics,
error-log retention and redaction need their own operator verification. Keep
traces/screenshots synthetic or privately reviewed; do not collect customer data
for release reports.
