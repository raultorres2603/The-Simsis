interface Env {
  ALLOWED_ORIGINS?: string;
  /** Which GitHub Release runs. Only a deployment sets them. */
  RELEASE_VERSION?: string;
  RELEASE_COMMIT?: string;
}

const PUBLIC_INSTANCES = ['plaza:001', 'plaza:002'] as const;
const DEFAULT_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function allowedOrigins(env: Env): string[] {
  const configured = env.ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return configured && configured.length > 0 ? configured : DEFAULT_ORIGINS;
}

function corsHeaders(request: Request, env: Env): Headers {
  const headers = new Headers({
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  });

  const origin = request.headers.get('Origin');
  if (origin && allowedOrigins(env).includes(origin)) {
    // The origin was found in the allowlist above.
    // nosemgrep: javascript.express.security.cors-misconfiguration.cors-misconfiguration
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-methods', 'GET,OPTIONS');
    headers.set('access-control-allow-headers', 'authorization,content-type');
    headers.set('vary', 'origin');
  }

  return headers;
}

function json(request: Request, env: Env, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(request, env) });
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    if (request.method !== 'GET') {
      return json(request, env, { error: 'method_not_allowed' }, 405);
    }

    if (url.pathname === '/health') {
      return json(request, env, {
        ok: true,
        service: 'the-simsis-api',
        version: env.RELEASE_VERSION ?? 'development',
        commit: env.RELEASE_COMMIT ?? null,
      });
    }

    // Static list for the prototype. Real load-aware matchmaking belongs in a
    // dedicated Durable Object once rooms report capacity (roadmap phase 5).
    if (url.pathname === '/api/instances') {
      return json(request, env, {
        instances: PUBLIC_INSTANCES.map((id) => ({
          id,
          kind: 'plaza',
          maxPlayers: 10,
          websocketPath: `/rooms/${id}`,
        })),
      });
    }

    if (url.pathname === '/api/matchmaking/plaza') {
      const roomId = PUBLIC_INSTANCES[Math.floor(Math.random() * PUBLIC_INSTANCES.length)];
      return json(request, env, {
        roomId,
        websocketPath: `/rooms/${roomId}`,
        note: 'Prototype matchmaking. Capacity is not checked yet.',
      });
    }

    return json(request, env, { error: 'not_found' }, 404);
  },
} satisfies ExportedHandler<Env>;
