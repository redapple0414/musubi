import type { SavedGift } from './gifts';
import type { OwnedGift } from './keepsakes';

export type CreatedGiftEntry = {
  id: string;
  created: number;
  local?: SavedGift;
  cloud?: OwnedGift;
};

// A shared gift can exist in both stores. Keep its local record so opening the
// card also restores details that are intentionally absent from gift links.
export function mergeCreatedGifts(
  saved: SavedGift[],
  owned: OwnedGift[],
): CreatedGiftEntry[] {
  const cloudById = new Map(owned.map((gift) => [gift.id, gift]));
  const seenLocal = new Set<string>();
  const seenShared = new Set<string>();
  const entries: CreatedGiftEntry[] = [];
  for (const local of [...saved].sort((a, b) => b.created - a.created)) {
    if (seenLocal.has(local.id)) continue;
    seenLocal.add(local.id);
    if (local.sharedId && seenShared.has(local.sharedId)) continue;
    if (local.sharedId) seenShared.add(local.sharedId);
    entries.push({
      id: local.id,
      created: local.created,
      local,
      cloud: local.sharedId ? cloudById.get(local.sharedId) : undefined,
    });
  }
  for (const cloud of cloudById.values()) {
    if (seenShared.has(cloud.id)) continue;
    entries.push({ id: cloud.id, created: cloud.created, cloud });
  }
  return entries.sort((a, b) => b.created - a.created);
}
