export interface GameServerEnv {
  PLAZA_ROOM: DurableObjectNamespace;
  ALLOWED_ORIGINS?: string;
  /** Supabase API base URL; tokens are verified against its public JWKS. */
  SUPABASE_URL?: string;
  /** Set to `1` locally to log verified account joins without token contents. */
  AUTH_DEBUG?: string;
}
