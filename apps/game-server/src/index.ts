import type { GameServerEnv } from './env';
import { PlazaRoom } from './rooms/PlazaRoom';
import { authorizeSocket } from './auth/socketAuth';
import { mayEnterRoom } from './auth/roomAccess';
import { roomHeaders } from './auth/roomHeaders';

export { PlazaRoom };

const ROOM_PATH =
  /^\/rooms\/((?:plaza|mall1?|cafe|park):[0-9]{3}|street:[0-9]{3,6}|house:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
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
      return Response.json({
        ok: true,
        service: 'the-simsis-game-server',
        version: env.RELEASE_VERSION ?? 'development',
        commit: env.RELEASE_COMMIT ?? null,
      });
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

    // Admission is fail-closed: the token is verified before the upgrade reaches
    // the Durable Object, and a socket without a good one is rejected with 401.
    const authorization = await authorizeSocket(request, {
      allowGuests: env.ALLOW_GUESTS === '1',
      supabaseUrl: env.SUPABASE_URL,
      supabaseJwksUrl: env.SUPABASE_JWKS_URL,
      onMissingConfig: () => {
        if (missingConfigWarned) return;
        missingConfigWarned = true;
        console.log('[auth] SUPABASE_URL is not set; no token can be verified');
      },
    });
    if (authorization.kind === 'rejected') {
      return new Response('Unauthorized', { status: 401 });
    }

    const uid = authorization.kind === 'authenticated' ? authorization.uid : undefined;
    if (!mayEnterRoom(roomId, uid)) {
      return new Response('This home is private', { status: 403 });
    }
    const room = env.PLAZA_ROOM.getByName(roomId);
    return room.fetch(new Request(request, { headers: roomHeaders(request.headers, uid) }));
  },
} satisfies ExportedHandler<GameServerEnv>;
