import { collectionFetch, checked, collectionKey } from './keepsakes';
import { gifts, type Profile, type Country } from './gifts';
import {
  safeOwnProfile,
  normalizeOwnProfile,
  type OwnProfile,
} from './own-profile';

const PROFILE_KEY = 'musubi-profile';
export const PROFILE_UPDATED = 'musubi-profile-updated';

export function cachedProfile(fallback: Country = 'japan'): Profile | null {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    if (raw.collectionKey && raw.collectionKey !== collectionKey()) return null;
    const own = safeOwnProfile(raw);
    if (!own) return null;
    return {
      ...own,
      country: gifts.some((gift) => gift.id === raw.country)
        ? raw.country
        : fallback,
    };
  } catch {
    return null;
  }
}

export function cacheProfile(own: OwnProfile): void {
  const previous = cachedProfile();
  const next = {
    ...own,
    country: previous?.country || 'japan',
    collectionKey: collectionKey(),
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
  } catch {
    // The server copy remains available if browser storage is full.
  }
  window.dispatchEvent(new CustomEvent(PROFILE_UPDATED, { detail: own }));
}

export async function readRemoteProfile(): Promise<OwnProfile | null> {
  const identity = collectionKey();
  const response = await collectionFetch('/api/profile').then(checked);
  const result = (await response.json()) as { profile?: unknown };
  if (collectionKey() !== identity) throw new Error('Collection changed');
  return result.profile ? safeOwnProfile(result.profile) : null;
}

export async function saveRemoteProfile(
  profile: OwnProfile,
  options: { onlyIfMissing?: boolean } = {},
): Promise<OwnProfile> {
  const identity = collectionKey();
  const normalized = normalizeOwnProfile(profile);
  const response = await collectionFetch('/api/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...(options.onlyIfMissing ? { 'If-None-Match': '*' } : {}),
    },
    body: JSON.stringify(normalized),
  }).then(checked);
  const result = (await response.json()) as { profile: unknown };
  if (collectionKey() !== identity) throw new Error('Collection changed');
  const saved = safeOwnProfile(result.profile);
  if (!saved) throw new Error('Invalid profile response');
  cacheProfile(saved);
  return saved;
}
