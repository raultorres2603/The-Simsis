import { randomBytes } from 'node:crypto';
import { requestJson } from './http.mjs';

/** A new key goes only in `apikey`; a legacy one is a JWT and also chooses the role. */
export const keyHeaders = (key) => ({
  apikey: key,
  ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}),
});

export const randomPassword = () => randomBytes(24).toString('base64url');

/**
 * An account for the checks, already confirmed: nobody reads its email. If it exists, from a setup
 * that stopped halfway, it gets the new password.
 */
export async function ensureTestAccount({ supabaseUrl, serviceKey, email, password }) {
  const url = `${supabaseUrl}/auth/v1/admin/users`;
  const headers = keyHeaders(serviceKey);
  const body = { email, password, email_confirm: true };
  const { status } = await requestJson(url, { method: 'POST', headers, body, allow: [422] });
  if (status !== 422) return;
  const { json } = await requestJson(`${url}?per_page=1000`, { headers });
  const existing = json.users.find((user) => user.email === email);
  if (!existing) throw new Error(`Supabase refuses the account ${email}`);
  await requestJson(`${url}/${existing.id}`, { method: 'PUT', headers, body: { password } });
}
