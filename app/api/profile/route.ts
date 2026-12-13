import { owner } from '@/lib/cloud-store';
import { body, json, failure, APIError } from '@/lib/server-ai';
import {
  readOwnProfile,
  writeOwnProfile,
  seedOwnProfile,
} from '@/lib/profile-store';
import { normalizeOwnProfile } from '@/lib/own-profile';

export async function GET(request: Request) {
  try {
    return json({ profile: await readOwnProfile(await owner(request)) });
  } catch (error) {
    return failure(error);
  }
}
export async function PUT(request: Request) {
  try {
    const own = await owner(request);
    const raw = await body(request, 40_000);
    let normalized;
    try {
      normalized = normalizeOwnProfile(raw);
    } catch {
      throw new APIError('Check your profile name and country.', 400);
    }
    const profile =
      request.headers.get('if-none-match') === '*'
        ? (await seedOwnProfile(own, normalized)).profile
        : await writeOwnProfile(own, normalized);
    return json({ profile });
  } catch (error) {
    return failure(error);
  }
}
