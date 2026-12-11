import { Eye, EyeOff, LogOut, UserRound } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { isAuthConfigured } from './client';
import { signIn, signOut, signUp } from './authActions';
import { useTranslation } from '../state/useGameStore';
import { useAuthStore } from './useAuthStore';

type AccountTab = 'signIn' | 'signUp';

export function AccountPanel() {
  const { t } = useTranslation();
  const status = useAuthStore((state) => state.status);
  const email = useAuthStore((state) => state.email);
  const error = useAuthStore((state) => state.error);
  const notice = useAuthStore((state) => state.notice);
  const clearFeedback = useAuthStore((state) => state.clearFeedback);

  const [tab, setTab] = useState<AccountTab>('signIn');
  const [draftEmail, setDraftEmail] = useState('');
  const [draftPassword, setDraftPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const emailId = useId();
  const passwordId = useId();
  const feedbackId = useId();

  const configured = isAuthConfigured();
  const pending = status === 'pending';
  const signedIn = status === 'signed-in';

  const switchTab = (next: AccountTab) => {
    setTab(next);
    clearFeedback();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const email = draftEmail.trim();
    if (!email || !draftPassword) return;
    const action = tab === 'signIn' ? signIn : signUp;
    void action(email, draftPassword).then(() => setDraftPassword(''));
  };

  if (signedIn) {
    return (
      <div className="account-panel">
        <div className="account-identity">
          <span className="account-identity__icon" aria-hidden="true">
            <UserRound size={22} />
          </span>
          <p className="account-identity__line">
            {t('account.signedInAs', { email: email ?? '' })}
          </p>
        </div>
        {notice ? (
          <p id={feedbackId} className="account-feedback" role="status">
            {t(notice)}
          </p>
        ) : null}
        <button
          type="button"
          className="button button--ghost account-submit"
          onClick={() => void signOut()}
        >
          <LogOut size={18} aria-hidden="true" />
          {t('account.signOut')}
        </button>
      </div>
    );
  }

  return (
    <div className="account-panel">
      <div className="account-tabs" role="group" aria-label={t('account.title')}>
        <button
          type="button"
          className="account-tab"
          aria-pressed={tab === 'signIn'}
          onClick={() => switchTab('signIn')}
        >
          {t('account.tab.signIn')}
        </button>
        <button
          type="button"
          className="account-tab"
          aria-pressed={tab === 'signUp'}
          onClick={() => switchTab('signUp')}
        >
          {t('account.tab.signUp')}
        </button>
      </div>

      {!configured ? (
        <p className="account-feedback" role="alert">
          {t('account.error.unreachable')}
        </p>
      ) : null}

      <form className="account-form" onSubmit={handleSubmit} noValidate>
        <div className="account-field">
          <label className="option-group__label" htmlFor={emailId}>
            {t('account.email')}
          </label>
          <input
            id={emailId}
            className="text-input"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={draftEmail}
            onChange={(event) => setDraftEmail(event.target.value)}
          />
        </div>

        <div className="account-field">
          <label className="option-group__label" htmlFor={passwordId}>
            {t('account.password')}
          </label>
          <div className="account-password">
            <input
              id={passwordId}
              className="text-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete={tab === 'signIn' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              value={draftPassword}
              onChange={(event) => setDraftPassword(event.target.value)}
            />
            <button
              type="button"
              className="icon-button account-password__toggle"
              aria-pressed={showPassword}
              aria-label={t(showPassword ? 'account.hidePassword' : 'account.showPassword')}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? (
                <EyeOff size={18} aria-hidden="true" />
              ) : (
                <Eye size={18} aria-hidden="true" />
              )}
            </button>
          </div>
          {tab === 'signUp' ? <p className="account-hint">{t('account.hint.password')}</p> : null}
        </div>

        <button
          type="submit"
          className="button button--primary account-submit"
          disabled={!configured || pending}
        >
          {pending
            ? t('account.pending')
            : t(tab === 'signIn' ? 'account.signIn' : 'account.signUp')}
        </button>
      </form>

      {(error ?? notice) ? (
        <p
          id={feedbackId}
          className={`account-feedback${notice && !error ? ' account-feedback--notice' : ''}`}
          role={error ? 'alert' : 'status'}
        >
          {t(error ?? notice ?? 'account.error.generic')}
        </p>
      ) : null}

      <p className="account-hint">{t('account.guestHint')}</p>
    </div>
  );
}
