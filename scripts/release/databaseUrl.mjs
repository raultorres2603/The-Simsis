/**
 * Address of the hosted database through the session pooler, which has IPv4. With it the CLI needs
 * no access token, so the daily copy holds one credential less.
 */
export function databaseUrl({ host, projectRef, password }) {
  if (!/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)) {
    throw new Error('SUPABASE_POOLER_HOST is not a pooler of Supabase');
  }
  const user = `postgres.${projectRef}`;
  return `postgresql://${user}:${encodeURIComponent(password)}@${host}:5432/postgres?sslmode=require`;
}
