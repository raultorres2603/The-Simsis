import { AUTH_UID_HEADER } from './socketAuth';

/**
 * Builds the headers forwarded to the Durable Object. The room must only ever
 * see a server-set identity: overwrite the header with a verified uid, and
 * strip any client-supplied value on the guest path, because non-browser
 * clients can set arbitrary headers.
 */
export function roomHeaders(source: Headers, authUid?: string): Headers {
  const headers = new Headers(source);
  if (authUid) headers.set(AUTH_UID_HEADER, authUid);
  else headers.delete(AUTH_UID_HEADER);
  return headers;
}
