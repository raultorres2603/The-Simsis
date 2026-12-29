const REQUEST_TIMEOUT_MS = 30_000;

/**
 * A JSON request. The error names the method, the path and the status, and only the message of the
 * provider: a body or a header could hold a secret, and logs are public.
 */
export async function requestJson(url, { method = 'GET', headers = {}, body, allow = [] } = {}) {
  const response = await fetch(url, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const json = await response.json().catch(() => null);
  if (response.ok || allow.includes(response.status)) return { status: response.status, json };
  const message = json?.errors?.[0]?.message ?? json?.message ?? '';
  const { host, pathname } = new URL(url);
  throw new Error(`${method} ${host}${pathname} answered ${response.status} ${message}`.trim());
}
