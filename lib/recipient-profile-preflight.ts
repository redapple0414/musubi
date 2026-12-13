import type { OwnProfile } from './own-profile';
import {
  cachedProfile,
  readRemoteProfile,
  saveRemoteProfile,
} from './profile-client';
import { isRegistrationComplete } from './recipient-onboarding';

export class ProfileRegistrationRequired extends Error {
  constructor(readonly profile: OwnProfile) {
    super('profileRegistrationRequired');
    this.name = 'ProfileRegistrationRequired';
  }
}

/** A new recipient is seeded by the gift. A known local identity wins first. */
export function prepareRecipientProfile(): Promise<void> | undefined {
  const cached = cachedProfile();
  if (!cached?.name?.trim()) return;
  return (async () => {
    const remote = await readRemoteProfile();
    const known = remote || cached;
    if (!isRegistrationComplete(known))
      throw new ProfileRegistrationRequired(known);
    if (!remote) {
      const canonical = await saveRemoteProfile(cached, {
        onlyIfMissing: true,
      });
      if (!isRegistrationComplete(canonical))
        throw new ProfileRegistrationRequired(canonical);
    }
  })();
}
