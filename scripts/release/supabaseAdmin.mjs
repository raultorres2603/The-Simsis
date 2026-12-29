import { randomBytes } from 'node:crypto';
import { requestJson } from './http.mjs';

/** A new key goes only in `apikey`; a legacy one is a JWT and also chooses the role. */
export const keyHeaders = (key) => ({
  apikey: key,
  ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}),
});

export const randomPassword = () => randomBytes(24).toString('base64url');

/** An account for the checks, already confirmed: nobody reads its email. */
export const createTestAccount = ({ supabaseUrl, serviceKey, email, password }) =>
  requestJson(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    headers: keyHeaders(serviceKey),
    body: { email, password, email_confirm: true },
  });
