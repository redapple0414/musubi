'use client';
import { useState } from 'react';
import { CheckCircle2, ChevronLeft, RefreshCw } from 'lucide-react';
import { useAccount } from './account-boundary';
import { accountCopy } from '@/lib/account-copy';
import { isLocale } from '@/lib/i18n';
import { setDisplayLocale } from '@/lib/display-language';

export default function AccountPage() {
  const account = useAccount();
  const [syncing, setSyncing] = useState(false);
  if (!account) return null;
  const { locale, loading, failed, syncState } = account;
  // A native-account change must not leave the previous person's name visible.
  const status = loading || failed ? null : account.status;
  const t = accountCopy[locale];
  const busy = loading || syncing;
  const locked =
    status?.requiresSignIn || (status?.browserConflict && !status.connected);
  const sync = async () => {
    setSyncing(true);
    try {
      await account.synchronize();
    } catch {
      /* The boundary keeps local artwork and exposes a retry. */
    } finally {
      setSyncing(false);
    }
  };
  return (
    <main className="account-page">
      <header className="account-page-heading">
        <a href={'/?lang=' + locale} aria-label={t.back}>
          <ChevronLeft size={22} />
        </a>
        <h1>{locked ? t.recoveryTitle : t.accessTitle}</h1>
        <select
          aria-label="Language"
          value={locale}
          onChange={(event) => {
            if (isLocale(event.target.value))
              setDisplayLocale(event.target.value);
          }}
        >
          <option value="en">English</option>
          <option value="ja">日本語</option>
          <option value="es">Español</option>
          <option value="pt">Português</option>
          <option value="hi">हिन्दी</option>
        </select>
      </header>
      <section className="account-panel">
        {locked ? (
          <>
            <p>{t.recoveryIntro}</p>
            <a
              className="primary account-action"
              target="_top"
              href={
                '/signin-with-chatgpt?return_to=' +
                encodeURIComponent('/account?lang=' + locale)
              }
            >
              {t.recoverySignIn}
            </a>
          </>
        ) : (
          <>
            <p>{t.accessIntro}</p>
            <a className="primary account-action" href={'/?lang=' + locale}>
              {t.continue}
            </a>
          </>
        )}
        {!status && loading && (
          <span
            className="profile-gate-spinner"
            aria-label={locale === 'ja' ? '読み込み中' : 'Loading'}
          />
        )}
        {status?.connected && (
          <>
            <div className="account-connected">
              <CheckCircle2 size={20} />
              <div>
                <strong>{t.connected}</strong>
                {status.displayName && <p>{status.displayName}</p>}
              </div>
            </div>
            <div className="account-sync-controls">
              <button
                className="ghost account-action"
                disabled={busy || syncState === 'syncing'}
                onClick={() => void sync()}
              >
                <RefreshCw size={17} />
                {syncState === 'syncing' ? t.syncing : t.sync}
              </button>
              <output
                className={
                  syncState === 'error' ? 'inline-error' : 'account-note'
                }
              >
                {syncState === 'error'
                  ? t.syncFailed
                  : syncState === 'synced'
                    ? t.synced
                    : ''}
              </output>
            </div>
          </>
        )}
        {failed && (
          <div role="alert">
            <p className="inline-error">{t.loadFailed}</p>
            <button
              className="ghost"
              disabled={busy}
              onClick={() => void account.refresh()}
            >
              {t.retry}
            </button>
          </div>
        )}
        {status?.signedIn && (
          <a
            className="account-sign-out"
            target="_top"
            href={
              '/signout-with-chatgpt?return_to=' +
              encodeURIComponent('/account?lang=' + locale)
            }
          >
            {t.signOut}
          </a>
        )}
      </section>
    </main>
  );
}
