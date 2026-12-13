'use client';
import { GiftCulture } from './gift-culture';
import { ScotlandStory } from './scotland-connection';
import { CulturalGiftArtwork } from './cultural-gift-artwork';
import { resolveGiftType } from '@/lib/gift-types';
import type { Locale } from '@/lib/i18n';
import type { DarumaPupil } from '@/lib/daruma';
import type { PublicGift } from '@/lib/keepsakes';

type DisplayGift = Pick<
  PublicGift,
  | 'country'
  | 'giftType'
  | 'name'
  | 'giver'
  | 'design'
  | 'language'
  | 'format'
  | 'daruma'
>;
export function CollectionGiftArtwork({
  gift,
  locale,
  image,
  audio,
  onError,
  onDarumaComplete,
}: {
  gift: DisplayGift;
  locale: Locale;
  image?: string | null;
  audio?: string | null;
  onError?: () => void;
  onDarumaComplete?: (image: Blob, pupil: DarumaPupil) => Promise<void>;
}) {
  return (
    <CulturalGiftArtwork
      country={gift.country}
      giftType={gift.giftType}
      name={gift.name}
      design={gift.design}
      locale={locale}
      art={image}
      audio={audio}
      format={gift.format}
      language={gift.language}
      onError={onError}
      daruma={gift.daruma}
      onDarumaComplete={onDarumaComplete}
    />
  );
}
export function CollectionGiftDescription({
  gift,
  locale,
  compactSummary = false,
  place,
}: {
  gift: DisplayGift;
  locale: Locale;
  compactSummary?: boolean;
  place?: string;
}) {
  return (
    <GiftCulture
      compactSummary={compactSummary}
      name={gift.name}
      place={place}
      country={gift.country}
      giftType={gift.giftType}
      locale={locale}
      giftLanguage={gift.language || locale}
      design={gift.design}
    >
      {resolveGiftType(gift.country, gift.giftType) === 'tartan' && (
        <ScotlandStory
          connection={gift.design.scottishConnection}
          name={gift.name}
          giver={gift.giver}
          colors={gift.design.colors}
          locale={locale}
        />
      )}
    </GiftCulture>
  );
}
