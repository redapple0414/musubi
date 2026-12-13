import type { SavedGift } from './gifts';
import { idPattern } from './keepsakes';

export type EncounterGiftSummary = {
  id: string;
  encounter?: string;
  title: string;
  country: string;
  giftType?: string;
  created: number;
  image: boolean;
};
export type EncounterHistoryGift = EncounterGiftSummary & {
  localImage?: Blob;
  sharedId?: string;
};

/** Use stable associations, never a person's editable display name. */
export function encounterCreatedGifts(
  encounter: string,
  saved: SavedGift[],
  owned: EncounterGiftSummary[],
): EncounterHistoryGift[] {
  if (!idPattern.test(encounter)) return [];
  const shared = new Map(
    owned
      .filter((gift) => gift.encounter === encounter)
      .map((gift) => [gift.id, gift]),
  );
  const seen = new Set<string>();
  const result: EncounterHistoryGift[] = [];
  for (const gift of [...saved].sort((a, b) => b.created - a.created)) {
    if (
      gift.encounterId !== encounter &&
      !(gift.sharedId && shared.has(gift.sharedId))
    )
      continue;
    const key = gift.sharedId || gift.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: gift.id,
      encounter,
      title: gift.design.title || gift.input.name,
      country: gift.input.country,
      giftType: gift.input.giftType,
      created: gift.created,
      image: !!gift.image || !!shared.get(key)?.image,
      ...(gift.image ? { localImage: gift.image } : {}),
      ...(gift.sharedId ? { sharedId: gift.sharedId } : {}),
    });
  }
  for (const gift of shared.values()) {
    if (seen.has(gift.id)) continue;
    seen.add(gift.id);
    result.push({ ...gift, sharedId: gift.id });
  }
  return result.sort((a, b) => b.created - a.created);
}

/** A small owner-only card projection, without profile/recipient seed/private notes. */
export function encounterGiftSummary(row: {
  id: string;
  metadata: string;
  created: number;
  image: string | null;
  encounter?: string | null;
}): EncounterGiftSummary {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(row.metadata) || {};
  } catch {
    /* Keep a legacy gift reachable. */
  }
  const design =
    raw.design && typeof raw.design === 'object'
      ? (raw.design as Record<string, unknown>)
      : {};
  const title =
    typeof design.title === 'string'
      ? design.title
      : typeof raw.name === 'string'
        ? raw.name
        : '';
  return {
    id: row.id,
    title: title.slice(0, 300),
    country: typeof raw.country === 'string' ? raw.country.slice(0, 30) : '',
    ...(typeof raw.giftType === 'string'
      ? { giftType: raw.giftType.slice(0, 30) }
      : {}),
    ...(row.encounter ? { encounter: row.encounter } : {}),
    created: row.created,
    image: !!row.image,
  };
}
