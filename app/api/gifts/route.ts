import {
  cloud,
  owner,
  ownerScope,
  boundedForm,
  field,
  mediaFile,
  putMedia,
  uploadLimit,
  validId,
} from '@/lib/cloud-store';
import {
  failure,
  json,
  validateInput,
  cleanDesign,
  APIError,
} from '@/lib/server-ai';
import { randomToken } from '@/lib/keepsakes';
import { normalizeSocialLinks } from '@/lib/social-links';
import { normalizeSenderProfile } from '@/lib/sender-profile';
import { seedOwnProfile } from '@/lib/profile-store';
import { recipientProfileSeed } from '@/lib/recipient-profile-seed';
import { hasGiftMedia } from '@/lib/gift-media';
import { resolveGiftType } from '@/lib/gift-types';
import { normalizeDarumaProgress } from '@/lib/daruma';
export async function GET(request: Request) {
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const { results } = await cloud()
      .DB.prepare(
        'SELECT id,metadata,image,audio,encounter,created FROM shared_gifts WHERE owner IN (SELECT value FROM json_each(?)) ORDER BY created DESC LIMIT 2000',
      )
      .bind(scope)
      .all<{
        id: string;
        metadata: string;
        image: string | null;
        audio: string | null;
        encounter: string | null;
        created: number;
      }>();
    return json({
      gifts: results.map((r) => ({
        ...JSON.parse(r.metadata),
        id: r.id,
        image: !!r.image,
        audio: !!r.audio,
        encounter: r.encounter,
        created: r.created,
      })),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  const uploaded: string[] = [];
  try {
    const own = await owner(request);
    const scope = await ownerScope(own);
    const form = await boundedForm(request);
    const { DB } = cloud();
    let raw;
    try {
      raw = JSON.parse(field(form, 'gift', 80000, true));
    } catch {
      throw new APIError('Invalid gift.');
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
      throw new APIError('Invalid gift.');
    const input = validateInput(raw.input),
      design = cleanDesign(raw.design, input.country, input.giftType);
    let daruma;
    try {
      daruma = normalizeDarumaProgress(raw.daruma);
    } catch {
      throw new APIError('Invalid daruma progress.');
    }
    if (daruma && resolveGiftType(input.country, input.giftType) !== 'daruma')
      throw new APIError('Invalid gift progress.');
    let giverSocials;
    let giverProfile;
    try {
      giverSocials = normalizeSocialLinks(raw.giverSocials);
      giverProfile = normalizeSenderProfile(raw.giverProfile);
    } catch {
      throw new APIError('Invalid sender profile.');
    }
    const image = await mediaFile(form, 'image', 'image'),
      audio = await mediaFile(form, 'audio', 'audio');
    if (!hasGiftMedia({ ...input, design, image: !!image, audio: !!audio }))
      throw new APIError('Finish the gift before sharing.');
    const encounter = field(form, 'encounter', 32);
    if (
      encounter &&
      !(await DB.prepare(
        'SELECT id FROM encounters WHERE id=? AND owner IN (SELECT value FROM json_each(?))',
      )
        .bind(validId(encounter), scope)
        .first())
    )
      throw new APIError('Not found.', 404);
    await uploadLimit(request);
    const count = await DB.prepare(
      'SELECT count(*) AS n FROM shared_gifts WHERE owner IN (SELECT value FROM json_each(?))',
    )
      .bind(scope)
      .first<{ n: number }>();
    if ((count?.n || 0) >= 200)
      throw new APIError('Gift collection is full.', 429);
    await seedOwnProfile(own, {
      name: input.giver,
      ...giverProfile,
      socials: giverSocials,
    });
    const recipientSeed = recipientProfileSeed({
      name: input.name,
      homeCountry: input.recipientCountry,
    });
    const id = randomToken(16);
    const imageKey = await putMedia(image, 'gifts/' + id);
    if (imageKey) uploaded.push(imageKey);
    const audioKey = await putMedia(audio, 'gifts/' + id);
    if (audioKey) uploaded.push(audioKey);
    // Public projection excludes private encounter fields and API keys. An explicitly selected song-cover image is part of the gift.
    const { artPrompt: unused, ...publicDesign } = design;
    void unused;
    delete publicDesign.darumaPortrait;
    const metadata = {
      country: input.country,
      ...(input.giftType ? { giftType: input.giftType } : {}),
      name: input.name,
      giver: input.giver,
      ...(giverSocials.length ? { giverSocials } : {}),
      ...(giverProfile ? { giverProfile } : {}),
      language: input.language,
      ...(input.spokenLanguage ? { spokenLanguage: input.spokenLanguage } : {}),
      design: publicDesign,
      ...(daruma ? { daruma } : {}),
      format:
        resolveGiftType(input.country, input.giftType) === 'kaavad' &&
        raw.format === 'kaavad-v1'
          ? 'kaavad-v1'
          : undefined,
    };
    await DB.prepare(
      'INSERT INTO shared_gifts (id,owner,encounter,metadata,image,audio,created,recipient_seed,meeting_place) VALUES (?,?,?,?,?,?,?,?,?)',
    )
      .bind(
        id,
        own,
        encounter || null,
        JSON.stringify(metadata),
        imageKey,
        audioKey,
        Date.now(),
        JSON.stringify(recipientSeed),
        input.meetingPlace || '',
      )
      .run();
    return json({ id, url: new URL('/gift/' + id, request.url).href }, 201);
  } catch (e) {
    if (uploaded.length)
      await cloud()
        .GIFTS.delete(uploaded)
        .catch(() => {});
    return failure(e);
  }
}
