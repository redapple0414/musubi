import type { Country, Design } from './gifts';
import { resolveGiftType, type GiftType } from './gift-types';

export type GiftMedia = {
  country: Country;
  giftType?: GiftType;
  design: Pick<Design, 'song' | 'music'>;
  image: boolean;
  audio: boolean;
};
/** A saved or shared gift must include every medium its renderer needs. */
export function hasGiftMedia(gift: GiftMedia): boolean {
  let kind: GiftType;
  try {
    kind = resolveGiftType(gift.country, gift.giftType);
  } catch {
    return false;
  }
  if (
    gift.giftType === undefined &&
    gift.country === 'trinidad' &&
    gift.design.music &&
    !gift.design.song
  )
    return true;
  if (kind === 'calypso') return gift.audio;
  if (kind === 'robber') return gift.image && gift.audio;
  return gift.image;
}
