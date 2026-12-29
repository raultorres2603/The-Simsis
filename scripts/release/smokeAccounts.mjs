import { requestJson } from './http.mjs';

/** Accounts and data through the public APIs, as the browser uses them. */
export function createPlayerApi({ supabaseUrl, supabasePublishableKey }) {
  const headersOf = (token) => ({
    apikey: supabasePublishableKey,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  });
  const auth = (path, { token, ...options }) =>
    requestJson(`${supabaseUrl}/auth/v1${path}`, {
      method: 'POST',
      headers: headersOf(token),
      ...options,
    });
  return {
    settings: async () =>
      (await requestJson(`${supabaseUrl}/auth/v1/settings`, { headers: headersOf() })).json,
    signIn: async (body) => (await auth('/token?grant_type=password', { body })).json,
    refresh: async (refreshToken) => {
      const body = { refresh_token: refreshToken };
      return (await auth('/token?grant_type=refresh_token', { body })).json;
    },
    signOut: (token) => auth('/logout?scope=global', { token }),
    rest: (path, token, { prefer, ...options } = {}) =>
      requestJson(`${supabaseUrl}/rest/v1${path}`, {
        headers: { ...headersOf(token), ...(prefer ? { prefer } : {}) },
        ...options,
      }),
  };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export async function checkAuthSettings(api) {
  const settings = await api.settings();
  assert(settings.mailer_autoconfirm === false, 'accounts do not need to confirm their email');
  assert(settings.disable_signup === false, 'nobody can register');
  assert(settings.external?.email === true, 'accounts with email are off');
  assert(settings.external?.anonymous_users !== true, 'anonymous accounts are on');
}

const profilePath = (id) => `/profiles?select=display_name&id=eq.${id}`;

async function ensureCharacter(api, { access_token: token, user }) {
  const options = { method: 'POST', prefer: 'resolution=ignore-duplicates' };
  const profile = { id: user.id, display_name: 'Prueba', locale: 'es' };
  await api.rest('/profiles?on_conflict=id', token, { ...options, body: profile });
  const character = { user_id: user.id };
  await api.rest('/characters?on_conflict=user_id', token, { ...options, body: character });
}

/** What a player saves is there after signing in again. */
export async function checkPersistence(api, account) {
  const session = await api.signIn(account);
  await ensureCharacter(api, session);
  const name = `Prueba ${Date.now() % 1_000_000}`;
  await api.rest(`/profiles?id=eq.${session.user.id}`, session.access_token, {
    method: 'PATCH',
    body: { display_name: name },
  });
  const later = await api.refresh((await api.signIn(account)).refresh_token);
  const { json } = await api.rest(profilePath(session.user.id), later.access_token);
  assert(json.length === 1 && json[0].display_name === name, 'the profile was not saved');
  return later;
}

/** Row level security: nobody else reads or changes the data, nor the owner the money. */
export async function checkPermissions(api, owner, stranger) {
  const { id } = owner.user;
  const read = await api.rest(profilePath(id), stranger.access_token);
  assert(read.json.length === 0, 'an account reads the profile of another one');
  const written = await api.rest(`/profiles?id=eq.${id}`, stranger.access_token, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { display_name: 'Intruso' },
  });
  assert(written.json.length === 0, 'an account changes the profile of another one');
  // The same value would not harm even if the permission were wrong.
  const wallet = `/wallets?user_id=eq.${id}`;
  const { json: before } = await api.rest(`${wallet}&select=coins`, owner.access_token);
  assert(before.length === 1, 'the player has no wallet');
  const refused = await api.rest(wallet, owner.access_token, {
    method: 'PATCH',
    body: { coins: before[0].coins },
    allow: [401, 403],
  });
  assert(refused.status === 403, 'the browser can write the wallet');
  const anonymous = await api.rest('/profiles?select=id&limit=1', null, { allow: [401, 403] });
  assert([401, 403].includes(anonymous.status), 'somebody without an account reads profiles');
}
