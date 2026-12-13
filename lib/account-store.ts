import {
  accountHash,
  accountScope,
  browserOwner,
  browserToken,
  cloud,
  ownerScope,
} from './cloud-store';
import { safeOwnProfile, type OwnProfile } from './own-profile';
import { APIError } from './server-ai';

type Account = { canonical_owner: string };
type Membership = { account_hash: string; canonical_owner: string };
export type AccountStatus = {
  signedIn: boolean;
  connected: boolean;
  browserLinked: boolean;
  browserConflict: boolean;
  requiresSignIn: boolean;
  scope: string;
  displayName?: string;
  localProfile: OwnProfile | null;
  profile: OwnProfile | null;
};
function decodeProfile(raw?: string) {
  try {
    return raw ? safeOwnProfile(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function displayName(request: Request) {
  const raw = request.headers.get('oai-authenticated-user-full-name');
  if (
    raw &&
    request.headers.get('oai-authenticated-user-full-name-encoding') ===
      'percent-encoded-utf-8'
  ) {
    try {
      return decodeURIComponent(raw).slice(0, 200);
    } catch {
      /* use verified email */
    }
  }
  return (
    request.headers.get('oai-authenticated-user-email')?.slice(0, 254) ||
    undefined
  );
}
export async function accountStatus(request: Request): Promise<AccountStatus> {
  const token = browserToken(request),
    browser = await browserOwner(request),
    hash = await accountHash(request),
    { DB } = cloud();
  const account = hash
    ? await DB.prepare(
        'SELECT canonical_owner FROM account_collections WHERE account_hash=?',
      )
        .bind(hash)
        .first<Account>()
    : null;
  const linked = await DB.prepare(
    'SELECT account_hash,canonical_owner FROM account_members WHERE browser_owner=?',
  )
    .bind(browser)
    .first<Membership>();
  const local =
    !linked || linked.account_hash === hash
      ? await DB.prepare('SELECT metadata FROM profiles WHERE owner=?')
          .bind(browser)
          .first<{ metadata: string }>()
      : null;
  const localProfile = decodeProfile(local?.metadata);
  const canonical = account
    ? await DB.prepare(
        'SELECT metadata FROM profiles WHERE owner IN (SELECT value FROM json_each(?)) ORDER BY CASE WHEN owner=? THEN 0 ELSE 1 END,updated DESC LIMIT 1',
      )
        .bind(
          await ownerScope(account.canonical_owner),
          account.canonical_owner,
        )
        .first<{ metadata: string }>()
    : null;
  return {
    signedIn: !!hash,
    connected: !!account,
    browserLinked: !!linked && linked.account_hash === hash,
    browserConflict: !!hash && !!linked && linked.account_hash !== hash,
    requiresSignIn: !hash && !!linked,
    scope: account ? await accountScope(hash!) : token,
    ...(hash && displayName(request)
      ? { displayName: displayName(request) }
      : {}),
    localProfile,
    profile: account ? decodeProfile(canonical?.metadata) : localProfile,
  };
}

/** Explicit capability + native identity binding; existing records and IDs never move. */
export async function connectAccount(request: Request): Promise<AccountStatus> {
  const hash = await accountHash(request);
  if (!hash) throw new APIError('Sign in with ChatGPT first.', 401, 'signIn');
  const browser = await browserOwner(request),
    { DB } = cloud();
  const old = await DB.prepare(
    'SELECT account_hash FROM account_members WHERE browser_owner=?',
  )
    .bind(browser)
    .first<{ account_hash: string }>();
  if (old && old.account_hash !== hash)
    throw new APIError(
      'This browser is connected to another account.',
      409,
      'accountConflict',
    );
  try {
    await DB.batch([
      DB.prepare(
        'INSERT INTO account_collections (account_hash,canonical_owner) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM account_members WHERE browser_owner=? AND account_hash<>?) ON CONFLICT(account_hash) DO NOTHING',
      ).bind(hash, browser, browser, hash),
      DB.prepare(
        'INSERT INTO account_members (browser_owner,account_hash,canonical_owner) SELECT canonical_owner,account_hash,canonical_owner FROM account_collections WHERE account_hash=? AND NOT EXISTS (SELECT 1 FROM account_members WHERE browser_owner=? AND account_hash<>?) ON CONFLICT(browser_owner) DO NOTHING',
      ).bind(hash, browser, hash),
      DB.prepare(
        'INSERT INTO account_members (browser_owner,account_hash,canonical_owner) SELECT ?,account_hash,canonical_owner FROM account_collections WHERE account_hash=? AND NOT EXISTS (SELECT 1 FROM account_members WHERE browser_owner=? AND account_hash<>?) ON CONFLICT(browser_owner) DO NOTHING',
      ).bind(browser, hash, browser, hash),
    ]);
  } catch (error) {
    const conflict = await DB.prepare(
      'SELECT account_hash FROM account_members WHERE browser_owner=?',
    )
      .bind(browser)
      .first<{ account_hash: string }>();
    if (conflict && conflict.account_hash !== hash)
      throw new APIError(
        'This browser is connected to another account.',
        409,
        'accountConflict',
      );
    throw error;
  }
  const linked = await DB.prepare(
    'SELECT account_hash FROM account_members WHERE browser_owner=?',
  )
    .bind(browser)
    .first<{ account_hash: string }>();
  if (linked?.account_hash !== hash)
    throw new APIError(
      'Could not connect this browser. Please try again.',
      409,
      'accountConflict',
    );
  return accountStatus(request);
}
