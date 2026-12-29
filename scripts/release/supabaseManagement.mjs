import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { requestJson } from './http.mjs';
import { REPO_ROOT } from './paths.mjs';
import { readJsonc } from './productionConfig.mjs';

const API = 'https://api.supabase.com/v1';
export const BREVO_SMTP = { host: 'smtp-relay.brevo.com', port: '587' };
/** Seconds between two mails to the same person. The local stack uses one, for its tests. */
const SECONDS_BETWEEN_EMAILS = 60;

export function createSupabaseManagement({ token, projectRef, api = API }) {
  const headers = { authorization: `Bearer ${token}` };
  const project = `${api}/projects/${projectRef}`;
  const call = async (url, options = {}) => (await requestJson(url, { headers, ...options })).json;
  return {
    project: () => call(project),
    organization: (slug) => call(`${api}/organizations/${slug}`),
    appliedMigrations: async () =>
      (await call(`${project}/database/migrations`)).map(({ version }) => version).sort(),
    authConfig: () => call(`${project}/config/auth`),
    updateAuthConfig: (body) => call(`${project}/config/auth`, { method: 'PATCH', body }),
  };
}

const template = (path) => readFileSync(join(REPO_ROOT, path), 'utf8');

/**
 * How accounts work in production. `supabase/config.jsonc` decides, as in the local stack; only
 * the addresses and the mail server are different. Holds no secret.
 */
export function expectedAuthConfig(webOrigin) {
  const { auth } = readJsonc(join(REPO_ROOT, 'supabase', 'config.jsonc'));
  const { confirmation, recovery } = auth.email.template;
  return {
    site_url: webOrigin,
    uri_allow_list: `${webOrigin},${webOrigin}/`,
    disable_signup: !auth.enable_signup,
    external_anonymous_users_enabled: auth.enable_anonymous_sign_ins,
    mailer_autoconfirm: !auth.email.enable_confirmations,
    password_min_length: auth.minimum_password_length,
    refresh_token_rotation_enabled: auth.enable_refresh_token_rotation,
    security_refresh_token_reuse_interval: auth.refresh_token_reuse_interval,
    mailer_otp_exp: auth.email.otp_expiry,
    smtp_host: BREVO_SMTP.host,
    smtp_port: BREVO_SMTP.port,
    smtp_max_frequency: SECONDS_BETWEEN_EMAILS,
    // With the API the limit stays at two mails per hour unless it is sent.
    rate_limit_email_sent: auth.rate_limit.email_sent,
    rate_limit_otp: auth.rate_limit.sign_in_sign_ups,
    rate_limit_verify: auth.rate_limit.token_verifications,
    rate_limit_token_refresh: auth.rate_limit.token_refresh,
    mailer_subjects_confirmation: confirmation.subject,
    mailer_templates_confirmation_content: template(confirmation.content_path),
    mailer_subjects_recovery: recovery.subject,
    mailer_templates_recovery_content: template(recovery.content_path),
  };
}

/** Names of the settings that differ. Values stay out: the logs are public. */
export function authConfigProblems(expected, actual) {
  const different = Object.keys(expected).filter(
    (name) => String(actual[name] ?? '').trim() !== String(expected[name]).trim(),
  );
  const missing = ['smtp_user', 'smtp_admin_email'].filter((name) => !actual[name]);
  return [...different, ...missing];
}
