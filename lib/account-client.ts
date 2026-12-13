import { browserCollectionKey, tokenPattern } from './keepsakes';
import type { OwnProfile } from './own-profile';

export type AccountStatus = {
  signedIn: boolean;
  connected: boolean;
  browserLinked: boolean;
  browserConflict: boolean;
  requiresSignIn: boolean;
  scope: string;
  displayName?: string;
  localProfile?: OwnProfile | null;
  profile?: OwnProfile | null;
};

export async function accountRequest(
  connect = false,
  signal?: AbortSignal,
): Promise<AccountStatus> {
  const response = await fetch('/api/account', {
    method: connect ? 'POST' : 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
    headers: {
      Authorization: 'Bearer ' + browserCollectionKey(),
      ...(connect ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(connect ? { body: JSON.stringify({ action: 'connect' }) } : {}),
  });
  if (!response.ok)
    throw new Error(
      response.status === 409 ? 'accountConflict' : 'accountError',
    );
  const value = (await response.json()) as AccountStatus;
  if (
    !tokenPattern.test(value.scope) ||
    [
      'signedIn',
      'connected',
      'browserLinked',
      'browserConflict',
      'requiresSignIn',
    ].some((key) => typeof value[key as keyof AccountStatus] !== 'boolean')
  )
    throw new Error('accountError');
  return value;
}
