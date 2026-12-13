import type { Country } from './gifts';
import { creationCulture } from './creation-culture';
import { isCompleteOwnProfile } from './own-profile';
import { profileForRequest } from './profile-store';
import { APIError } from './server-ai';

export async function assertCreationAccess(
  request: Request,
  country: Country,
): Promise<void> {
  const profile = await profileForRequest(request);
  if (!isCompleteOwnProfile(profile))
    throw new APIError(
      'Please register your name and country.',
      403,
      'profile',
    );
  if (creationCulture(profile) !== country)
    throw new APIError(
      'Please choose the culture of your registered country.',
      403,
      'culture',
    );
}
