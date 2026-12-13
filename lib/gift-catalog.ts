import type { Locale } from './i18n';
import type { GiftType } from './gift-types';
import content from './gift-catalog-copy.json';

export type GiftArt = {
  src: string;
  quadrant?: number;
  /** Exact source-pixel rectangle, independent of the card's display proportions. */
  viewport?: readonly [number, number, number, number];
  imageSize?: readonly [number, number];
};

export type GiftCatalogEntry = {
  name: string;
  outcome: string;
  tagline: string;
  history: string;
  make: string;
  region: string;
  art: GiftArt;
  /** Retained as editorial provenance; it is not an extra step in the app. */
  source?: { label: string; url: string };
};

const catalog: Record<GiftType, Record<Locale, GiftCatalogEntry>> = content;

// The painted atlases are not exact quarter grids. Preserve each complete drawing
// and keep the next row out of the preview; source images remain unchanged.
const atlasViewports: Partial<
  Record<GiftType, readonly [number, number, number, number]>
> = {
  tartan: [0, 0, 640, 630],
  bagpipe: [640, 0, 614, 614],
  illumination: [0, 630, 640, 624],
  luckenbooth: [640, 614, 614, 640],
  mehndi: [0, 0, 640, 620],
  sari: [640, 0, 614, 620],
  kaavad: [0, 620, 640, 634],
  bollywood: [640, 620, 614, 634],
  alebrije: [0, 0, 640, 627],
  talavera: [640, 0, 614, 640],
  lucha: [0, 627, 640, 627],
  loteria: [620, 640, 634, 614],
  calypso: [0, 0, 640, 590],
  steelpan: [640, 0, 614, 570],
  moko: [0, 580, 640, 674],
  robber: [640, 570, 614, 684],
};

/** Curated introductions from the five existing musubi culture apps. */
export function getGift(giftType: GiftType, locale: Locale): GiftCatalogEntry {
  const gift = catalog[giftType][locale] || catalog[giftType].en;
  const viewport = atlasViewports[giftType];
  return viewport
    ? { ...gift, art: { ...gift.art, viewport, imageSize: [1254, 1254] } }
    : gift;
}

/** Keep the introduction legible while preserving its original wording. */
export function shortCultureText(text: string, maximum = 2): string {
  return (text.match(/[^.!?。！？।]+[.!?。！？।]?/gu) || [text])
    .slice(0, maximum)
    .map((sentence) => sentence.trim())
    .join(' ');
}
