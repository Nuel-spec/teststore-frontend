import { writeFile } from 'node:fs/promises';
const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:4000');
if (
  !['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) ||
  origin.username ||
  origin.password ||
  origin.pathname !== '/' ||
  origin.search ||
  origin.hash ||
  !['http:', 'https:'].includes(origin.protocol)
)
  throw new Error(
    'Only a loopback origin without credentials/path is permitted.',
  );
const probes = [
  ['/health', 200, 'ok'],
  ['/ready', 200, 'ready'],
  ['/api/v1/categories', 200],
  ['/api/v1/products?limit=1', 200],
  ['/api/v1/products?limit=51', 400, 'INVALID_INPUT'],
  ['/api/v1/products/not-a-uuid', 400, 'INVALID_INPUT'],
  ['/api/v1/products?unexpected=true', 400, 'INVALID_INPUT'],
  ['/api/v1/m15-missing?token=synthetic-marker', 404, 'NOT_FOUND'],
  ['/api/v1/me', 401, 'UNAUTHENTICATED'],
  ['/api/v1/support/threads', 401, 'UNAUTHENTICATED'],
  ['/api/v1/admin/payouts', 401, 'UNAUTHENTICATED'],
  [
    '/api/v1/admin/marketing/campaigns/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    401,
    'UNAUTHENTICATED',
  ],
];
const results = [];
for (const [path, expected, code] of probes) {
  try {
    const response = await fetch(new URL(path, origin), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { 'X-Request-ID': 'm15-read-only-smoke' },
    });
    const text = await response.text();
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      value = undefined;
    }
    const actualCode = response.ok ? value?.data?.status : value?.error?.code;
    const schemaOK =
      path === '/api/v1/categories'
        ? Array.isArray(value?.data)
        : path.startsWith('/api/v1/products?limit=1')
          ? Array.isArray(value?.data?.items) && value.data.items.length <= 1
          : true;
    results.push({
      path: path.split('?')[0],
      status: response.status,
      expected,
      requestIdPresent: !!response.headers.get('x-request-id'),
      passed:
        response.status === expected &&
        (!code || actualCode === code) &&
        schemaOK &&
        !text.includes('synthetic-marker'),
    });
  } catch {
    results.push({
      path: path.split('?')[0],
      status: null,
      expected,
      passed: false,
      reason:
        'Connection or bounded read unavailable; no backend process was started.',
    });
  }
}
const evidence = {
  checkedAt: new Date().toISOString(),
  origin: origin.origin,
  mode: 'local GET-only; no authentication or mutations',
  results,
};
await writeFile(
  new URL('../docs/release/local-backend.json', import.meta.url),
  JSON.stringify(evidence, null, 2) + '\n',
);
console.log(
  JSON.stringify(
    {
      mode: evidence.mode,
      passed: results.filter((r) => r.passed).length,
      total: results.length,
      ready: results.find((r) => r.path === '/ready')?.passed,
    },
    null,
    2,
  ),
);
// Saved evidence deliberately excludes response bodies, IDs, contacts and credentials.
process.exitCode = results.every((r) => r.passed) ? 0 : 1;
