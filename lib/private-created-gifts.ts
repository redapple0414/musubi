import type { Design, SavedGift } from './gifts';
import { validateInput } from './gifts';
import { normalizeDarumaProgress } from './daruma';
import { resolveGiftType } from './gift-types';
import { normalizeSenderProfile } from './sender-profile';
import { normalizeSocialLinks } from './social-links';
import { APIError } from './server-ai';

export type PrivateCreatedMetadata = Omit<
  SavedGift,
  | 'image'
  | 'audio'
  | 'darumaOriginalImage'
  | 'backupRevision'
  | 'backupFingerprint'
>;

/** Local generated UUIDs stay stable when a private collection moves browsers. */
export function privateCreatedId(raw: unknown): string {
  if (
    typeof raw !== 'string' ||
    !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(raw)
  )
    throw new APIError('Invalid saved gift.', 400);
  return raw;
}

function boundedValue(raw: unknown, depth = 0): unknown {
  if (depth > 8) throw new APIError('Invalid saved gift.');
  if (raw === null || typeof raw === 'boolean') return raw;
  if (typeof raw === 'string') {
    if (raw.length > 10000) throw new APIError('Invalid saved gift.');
    return raw;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (Array.isArray(raw)) {
    if (raw.length > 256) throw new APIError('Invalid saved gift.');
    return raw.map((item) => boundedValue(item, depth + 1));
  }
  if (raw && typeof raw === 'object') {
    const entries = Object.entries(raw);
    if (entries.length > 64) throw new APIError('Invalid saved gift.');
    return Object.fromEntries(
      entries.map(([key, value]) => {
        if (
          key.length > 80 ||
          ['__proto__', 'constructor', 'prototype'].includes(key)
        )
          throw new APIError('Invalid saved gift.');
        return [key, boundedValue(value, depth + 1)];
      }),
    );
  }
  throw new APIError('Invalid saved gift.');
}

/**
 * Private archival validation deliberately accepts historical design variants.
 * Generation-time validators can require fields added after those gifts existed.
 * Only known SavedGift fields enter this owner-only store; photos/contact drafts
 * and arbitrary request properties are never serialized.
 */
export function privateCreatedMetadata(raw: unknown): PrivateCreatedMetadata {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new APIError('Invalid saved gift.');
  const value = raw as Record<string, unknown>;
  const id = privateCreatedId(value.id);
  if (
    typeof value.created !== 'number' ||
    !Number.isSafeInteger(value.created) ||
    value.created <= 0 ||
    value.created > Date.now() + 300000
  )
    throw new APIError('Invalid saved gift date.');
  let input;
  try {
    input = validateInput(value.input);
  } catch {
    throw new APIError('Invalid saved gift details.');
  }
  if (
    !value.design ||
    typeof value.design !== 'object' ||
    Array.isArray(value.design)
  )
    throw new APIError('Invalid saved gift design.');
  const designValue = value.design as Record<string, unknown>;
  const design: Record<string, unknown> = {};
  for (const name of [
    'title',
    'subtitle',
    'recipientStory',
    'giverStory',
    'artPrompt',
    'kanji',
    'reading',
    'meaning',
    'nickname',
    'lyrics',
  ]) {
    if (
      typeof designValue[name] !== 'string' ||
      designValue[name].length > 10000
    )
      throw new APIError('Invalid saved gift design.');
    design[name] = designValue[name];
  }
  if (
    !Array.isArray(designValue.colors) ||
    designValue.colors.length > 8 ||
    !designValue.colors.every(
      (item) => typeof item === 'string' && /^#[a-f0-9]{6}$/i.test(item),
    )
  )
    throw new APIError('Invalid saved gift palette.');
  design.colors = designValue.colors;
  for (const name of [
    'darumaPortrait',
    'cards',
    'pipe',
    'pan',
    'performance',
    'culture',
    'alebrijeMeaning',
    'scottishConnection',
    'song',
    'music',
  ])
    if (designValue[name] !== undefined)
      design[name] = boundedValue(designValue[name]);
  let daruma, giverProfile, giverSocials;
  try {
    daruma = normalizeDarumaProgress(value.daruma);
    giverProfile = normalizeSenderProfile(value.giverProfile);
    giverSocials = normalizeSocialLinks(value.giverSocials);
  } catch {
    throw new APIError('Invalid saved gift profile or progress.');
  }
  const kind = resolveGiftType(input.country, input.giftType);
  if (daruma && kind !== 'daruma')
    throw new APIError('Invalid saved gift progress.');
  const sharedId = value.sharedId;
  const encounterId = value.encounterId;
  for (const item of [sharedId, encounterId])
    if (
      item !== undefined &&
      (typeof item !== 'string' || !/^[a-f0-9]{32}$/.test(item))
    )
      throw new APIError('Invalid saved gift connection.');
  if (
    value.format !== undefined &&
    (value.format !== 'kaavad-v1' || kind !== 'kaavad')
  )
    throw new APIError('Invalid saved gift format.');
  const metadata: PrivateCreatedMetadata = {
    id,
    created: value.created,
    input,
    design: design as Design,
    ...(typeof sharedId === 'string' ? { sharedId } : {}),
    ...(typeof encounterId === 'string' ? { encounterId } : {}),
    ...(value.format === 'kaavad-v1' ? { format: 'kaavad-v1' as const } : {}),
    ...(daruma ? { daruma } : {}),
    ...(giverProfile ? { giverProfile } : {}),
    ...(giverSocials.length ? { giverSocials } : {}),
  };
  if (JSON.stringify(metadata).length > 160000)
    throw new APIError('Saved gift details are too large.', 413);
  return metadata;
}
