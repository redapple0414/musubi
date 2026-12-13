'use client';
/* oxlint-disable react/react-compiler -- Account identity and private artwork follow browser navigation and storage. */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { accountRequest, type AccountStatus } from '@/lib/account-client';
import { accountCopy } from '@/lib/account-copy';
import { collectionKey, configureCollectionScope } from '@/lib/keepsakes';
import {
  DISPLAY_LANGUAGE_UPDATED,
  initialDisplayLocale,
} from '@/lib/display-language';
import {
  importBrowserGifts,
  prepareBrowserGifts,
  PRIVATE_SYNC_UPDATED,
  synchronizePrivateGifts,
} from '@/lib/storage';
import type { Locale } from '@/lib/i18n';
import { CollectionVisibilityContext } from '@/lib/collection-visibility-context';
import '@/app/account.css';

type SyncState = 'idle' | 'syncing' | 'synced' | 'error';
type AccountContextValue = {
  status: AccountStatus | null;
  loading: boolean;
  failed: boolean;
  locale: Locale;
  syncState: SyncState;
  connect: () => Promise<void>;
  synchronize: () => Promise<void>;
  refresh: () => Promise<void>;
};
const AccountContext = createContext<AccountContextValue | null>(null);
export function useAccount() {
  return useContext(AccountContext);
}

export default function AccountBoundary({ children }: { children: ReactNode }) {
  const path = usePathname();
  const accountPage = path === '/account';
  const [status, setStatus] = useState<AccountStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [locale, setLocale] = useState<Locale>('en');
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const sequence = useRef(0);
  const loadedScopes = useRef(new Set<string>());
  const statusRef = useRef<AccountStatus | null>(null);
  const active = useRef(true);
  const t = accountCopy[locale];
  const synchronize = useCallback(async () => {
    const identity = collectionKey();
    setSyncState('syncing');
    try {
      await synchronizePrivateGifts();
      if (active.current && identity === collectionKey())
        setSyncState('synced');
    } catch (error) {
      if (active.current && identity === collectionKey()) setSyncState('error');
      throw error;
    }
  }, []);
  const apply = useCallback(
    async (next: AccountStatus, revision: number) => {
      const current = () => active.current && sequence.current === revision;
      if (!current()) return;
      configureCollectionScope(next.scope, next.connected);
      statusRef.current = next;
      setStatus(next);
      // Existing browser records are adopted once into a separate identity store.
      try {
        await prepareBrowserGifts();
        if (!current() || collectionKey() !== next.scope) return;
        if (next.connected && !loadedScopes.current.has(next.scope)) {
          if (next.browserLinked && !next.browserConflict)
            await importBrowserGifts();
          if (!current() || collectionKey() !== next.scope) return;
          await synchronize();
          if (!current() || collectionKey() !== next.scope) return;
          loadedScopes.current.add(next.scope);
        }
      } catch {
        if (current()) setSyncState('error');
      }
    },
    [synchronize],
  );
  const refresh = useCallback(async () => {
    const revision = ++sequence.current;
    setLoading(true);
    setFailed(false);
    try {
      const next = await accountRequest();
      if (!active.current || sequence.current !== revision) return;
      await apply(next, revision);
    } catch {
      if (active.current && sequence.current === revision) setFailed(true);
    } finally {
      if (active.current && sequence.current === revision) setLoading(false);
    }
  }, [apply]);
  const connect = useCallback(async () => {
    const revision = ++sequence.current;
    setLoading(true);
    setFailed(false);
    try {
      const next = await accountRequest(true);
      if (!active.current || sequence.current !== revision) return;
      configureCollectionScope(next.scope, next.connected);
      statusRef.current = next;
      setStatus(next);
      await importBrowserGifts();
      if (
        !active.current ||
        sequence.current !== revision ||
        collectionKey() !== next.scope
      )
        return;
      await synchronize();
      if (
        !active.current ||
        sequence.current !== revision ||
        collectionKey() !== next.scope
      )
        return;
      loadedScopes.current.add(next.scope);
    } catch (error) {
      if (active.current && sequence.current === revision) setFailed(true);
      throw error;
    } finally {
      if (active.current && sequence.current === revision) setLoading(false);
    }
  }, [synchronize]);
  useEffect(() => {
    active.current = true;
    setLocale(initialDisplayLocale());
    void refresh();
    const language = () => setLocale(initialDisplayLocale());
    const focus = () => {
      void refresh();
    };
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<SyncState>).detail;
      if (['syncing', 'synced', 'error'].includes(detail)) setSyncState(detail);
    };
    window.addEventListener('focus', focus);
    window.addEventListener(DISPLAY_LANGUAGE_UPDATED, language);
    window.addEventListener(PRIVATE_SYNC_UPDATED, sync);
    return () => {
      active.current = false;
      ++sequence.current;
      window.removeEventListener('focus', focus);
      window.removeEventListener(DISPLAY_LANGUAGE_UPDATED, language);
      window.removeEventListener(PRIVATE_SYNC_UPDATED, sync);
    };
  }, [refresh]);
  const value = {
    status,
    loading,
    failed,
    locale,
    syncState,
    connect,
    synchronize,
    refresh,
  };
  if (accountPage)
    return (
      <AccountContext.Provider value={value}>
        {children}
      </AccountContext.Provider>
    );
  const locked =
    status?.requiresSignIn || (status?.browserConflict && !status.connected);
  return (
    <CollectionVisibilityContext.Provider value={loading || failed || !!locked}>
      <AccountContext.Provider value={value}>
        {status && !locked && (
          <div
            key={status.scope}
            inert={loading || failed || undefined}
            style={{ visibility: loading || failed ? 'hidden' : undefined }}
          >
            {children}
          </div>
        )}
        {(loading || failed || locked) && (
          <div className="account-gate-status">
            {loading ? (
              <span
                className="profile-gate-spinner"
                aria-label={locale === 'ja' ? '読み込み中' : 'Loading'}
              />
            ) : (
              <div className="account-gate-card">
                <p>{failed ? t.loadFailed : t.recoveryIntro}</p>
                {failed ? (
                  <button className="primary" onClick={() => void refresh()}>
                    {t.retry}
                  </button>
                ) : (
                  <a
                    className="primary"
                    href={
                      '/signin-with-chatgpt?return_to=' +
                      encodeURIComponent('/account?lang=' + locale)
                    }
                    target="_top"
                  >
                    {t.recoverySignIn}
                  </a>
                )}
              </div>
            )}
          </div>
        )}
        {!loading && !failed && !locked && syncState === 'error' && (
          <output className="account-sync-notice">
            <span>{t.syncFailed}</span>
            <button
              className="ghost"
              onClick={() => void synchronize().catch(() => {})}
            >
              {t.retry}
            </button>
          </output>
        )}
      </AccountContext.Provider>
    </CollectionVisibilityContext.Provider>
  );
}
