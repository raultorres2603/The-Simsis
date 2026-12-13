import { Eye, EyeOff, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { SUPPORTED_LOCALES, type Locale } from '@the-simsis/game-config';
import { isAuthConfigured } from './client';
import { requestPasswordReset, signIn, signUp } from './authActions';
import { useAuthStore } from './useAuthStore';
import { useGameStore, useTranslation } from '../state/useGameStore';

type LoginTab = 'signIn' | 'signUp';

const LOCALE_LABEL: Record<Locale, string> = { es: 'Español', en: 'English' };

/**
 * Entry gate shown over the live, blurred plaza when no valid session exists.
 *
 * It reuses the real Supabase actions; there is no local or guest shortcut. The
 * three.js renderer behind it is the same single plaza canvas used by gameplay,
 * only camera-locked by the scene rig.
 */
export function LoginScreen() {
  const { t } = useTranslation();
  const locale = useGameStore((state) => state.locale);
  const setLocale = useGameStore((state) => state.setLocale);
  const status = useAuthStore((state) => state.status);
  const error = useAuthStore((state) => state.error);
  const notice = useAuthStore((state) => state.notice);
  const clearFeedback = useAuthStore((state) => state.clearFeedback);

  const [tab, setTab] = useState<LoginTab>('signIn');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftPassword, setDraftPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const titleId = useId();
  const emailId = useId();
  const passwordId = useId();
  const feedbackId = useId();

  const configured = isAuthConfigured();
  const pending = status === 'pending';

  const switchTab = (next: LoginTab) => {
    setTab(next);
    setShowPassword(false);
    clearFeedback();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const email = draftEmail.trim();
    if (!email || !draftPassword) return;
    const action = tab === 'signIn' ? signIn : signUp;
    void action(email, draftPassword);
  };

  const handleForgotPassword = () => {
    if (pending) return;
    void requestPasswordReset(draftEmail.trim());
  };

  return (
    <div className="login-gate" data-ui-layer="true">
      <main className="login-panel" aria-labelledby={titleId}>
        <header className="login-panel__header">
          <p className="login-brand">
            {t('brand.name')}
            <span>{t('brand.area')}</span>
          </p>
          <div className="login-locale" role="group" aria-label={t('settings.language')}>
            {SUPPORTED_LOCALES.map((code) => (
              <button
                key={code}
                type="button"
                className="login-locale__button"
                aria-pressed={locale === code}
                aria-label={LOCALE_LABEL[code]}
                onClick={() => setLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </header>

        <div className="login-panel__intro">
          <h1 id={titleId} className="login-title">
            {t('login.title')}
          </h1>
          <p className="login-subtitle">{t('login.subtitle')}</p>
        </div>

        <div className="login-tabs" role="group" aria-label={t('account.title')}>
          <button
            type="button"
            className="login-tab"
            aria-pressed={tab === 'signIn'}
            onClick={() => switchTab('signIn')}
          >
            <LogIn size={18} aria-hidden="true" />
            {t('account.tab.signIn')}
          </button>
          <button
            type="button"
            className="login-tab"
            aria-pressed={tab === 'signUp'}
            onClick={() => switchTab('signUp')}
          >
            <UserPlus size={18} aria-hidden="true" />
            {t('account.tab.signUp')}
          </button>
        </div>

        {!configured ? (
          <p className="login-feedback login-feedback--error" role="alert">
            {t('account.error.unreachable')}
          </p>
        ) : null}

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label className="login-label" htmlFor={emailId}>
              {t('account.email')}
            </label>
            <input
              id={emailId}
              className="login-input"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={draftEmail}
              onChange={(event) => setDraftEmail(event.target.value)}
            />
          </div>

          <div className="login-field">
            <label className="login-label" htmlFor={passwordId}>
              {t('account.password')}
            </label>
            <div className="login-password">
              <input
                id={passwordId}
                className="login-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'signIn' ? 'current-password' : 'new-password'}
                minLength={6}
                required
                value={draftPassword}
                onChange={(event) => setDraftPassword(event.target.value)}
              />
              <button
                type="button"
                className="login-password__toggle"
                aria-pressed={showPassword}
                aria-label={t(showPassword ? 'account.hidePassword' : 'account.showPassword')}
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? (
                  <EyeOff size={20} aria-hidden="true" />
                ) : (
                  <Eye size={20} aria-hidden="true" />
                )}
              </button>
            </div>
            {tab === 'signUp' ? <p className="login-hint">{t('account.hint.password')}</p> : null}
          </div>

          <button
            type="submit"
            className="login-submit"
            disabled={!configured || pending}
            aria-describedby={error || notice ? feedbackId : undefined}
          >
            {pending
              ? t('account.pending')
              : t(tab === 'signIn' ? 'account.signIn' : 'account.signUp')}
          </button>
        </form>

        {tab === 'signIn' ? (
          <button
            type="button"
            className="login-forgot"
            onClick={handleForgotPassword}
            disabled={!configured || pending}
          >
            {t('account.forgotPassword')}
          </button>
        ) : null}

        {(error ?? notice) ? (
          <p
            id={feedbackId}
            className={`login-feedback ${error ? 'login-feedback--error' : 'login-feedback--notice'}`}
            role={error ? 'alert' : 'status'}
          >
            <Sparkles size={16} aria-hidden="true" />
            {t(error ?? notice ?? 'account.error.generic')}
          </p>
        ) : null}
      </main>
    </div>
  );
}
