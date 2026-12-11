import type { GameServerEnv } from './env';
import { PlazaRoom } from './rooms/PlazaRoom';
import { AUTH_UID_HEADER, authorizeSocket } from './auth/socketAuth';

export { PlazaRoom };

const ROOM_PATH =
  /^\/rooms\/((?:plaza|cafe|park):[0-9]{3}|house:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
const DEFAULT_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

let missingConfigWarned = false;

function allowedOrigins(env: GameServerEnv): string[] {
  const configured = env.ALLOWED_ORIGINS?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return configured && configured.length > 0 ? configured : DEFAULT_ORIGINS;
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'the-simsis-game-server' });
    }

    const match = ROOM_PATH.exec(url.pathname);
    if (!match) {
      return new Response('Not found', { status: 404 });
    }

    const origin = request.headers.get('Origin');
    if (origin && !allowedOrigins(env).includes(origin)) {
      return new Response('Origin not allowed', { status: 403 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket upgrade', { status: 426 });
    }

    const roomId = match[1];
    if (!roomId) {
      return new Response('Invalid room', { status: 400 });
    }

    // Admission stays fail-closed: an offered token is verified before the
    // upgrade reaches the Durable Object, and a bad one is rejected with 401.
    const authorization = await authorizeSocket(request, {
      supabaseUrl: env.SUPABASE_URL,
      onMissingConfig: () => {
        if (missingConfigWarned) return;
        missingConfigWarned = true;
        console.log('[auth] SUPABASE_URL is not set; every room join runs as a guest');
      },
    });
    if (authorization.kind === 'rejected') {
      return new Response('Unauthorized', { status: 401 });
    }

    const room = env.PLAZA_ROOM.getByName(roomId);
    if (authorization.kind === 'authenticated') {
      // The verified account id is passed to the Durable Object as an internal
      // header; the browser can never set it because verification happens first.
      const headers = new Headers(request.headers);
      headers.set(AUTH_UID_HEADER, authorization.uid);
      return room.fetch(new Request(request, { headers }));
    }

    return room.fetch(request);
  },
} satisfies ExportedHandler<GameServerEnv>;
