export interface GameServerEnv {
  PLAZA_ROOM: DurableObjectNamespace;
  ALLOWED_ORIGINS?: string;
  /** Which GitHub Release runs. Only a deployment sets them. */
  RELEASE_VERSION?: string;
  RELEASE_COMMIT?: string;
  /** Supabase API base URL; also the token issuer (`<url>/auth/v1`). */
  SUPABASE_URL?: string;
  /**
   * Optional JWKS endpoint override. Containers cannot reach the host's
   * `127.0.0.1` API URL, so the issuer stays public while keys are fetched
   * through `host.containers.internal`.
   */
  SUPABASE_JWKS_URL?: string;
  /**
   * TASK-055: optional REST base for the needs RPCs when `SUPABASE_URL` is not
   * reachable from the server (a container cannot reach the host loopback).
   */
  SUPABASE_REST_URL?: string;
  /**
   * TASK-055: server-side only service key for the needs RPCs (`sb_secret_…` or
   * a legacy service_role JWT). Without it needs stay unavailable. Never logged,
   * never sent to a browser, never committed.
   */
  SUPABASE_SERVICE_ROLE_KEY?: string;
  /**
   * Set to `1` only in the local containers, whose smoke job has no accounts. Without it a socket
   * needs a valid access token: there is no anonymous play. Never set it on a deployed server.
   */
  ALLOW_GUESTS?: string;
  /** Set to `1` locally to log verified account joins without token contents. */
  AUTH_DEBUG?: string;
}
