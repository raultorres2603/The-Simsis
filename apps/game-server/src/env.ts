export interface GameServerEnv {
  PLAZA_ROOM: DurableObjectNamespace;
  ALLOWED_ORIGINS?: string;
  /** Supabase API base URL; also the token issuer (`<url>/auth/v1`). */
  SUPABASE_URL?: string;
  /**
   * Optional JWKS endpoint override. Containers cannot reach the host's
   * `127.0.0.1` API URL, so the issuer stays public while keys are fetched
   * through `host.containers.internal`.
   */
  SUPABASE_JWKS_URL?: string;
  /** Set to `1` locally to log verified account joins without token contents. */
  AUTH_DEBUG?: string;
}
