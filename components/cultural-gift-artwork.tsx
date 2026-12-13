'use client';
/* oxlint-disable next/no-img-element -- Artwork is a local Blob or capability media URL. */
import { useMemo } from 'react';
import type { Country, Design, SavedGift } from '@/lib/gifts';
import { resolveGiftType, type GiftType } from '@/lib/gift-types';
import { messages, type Locale } from '@/lib/i18n';
import CarnivalSong from './carnival-song';
import MusicGift from './music-gift';
import { useObjectURL } from './keepsake-ui';
import {
  BagpipeArtwork,
  BollywoodArtwork,
  KaavadArtwork,
  LoteriaArtwork,
  MehndiArtwork,
  MokoArtwork,
  RobberArtwork,
  SariArtwork,
  SteelpanArtwork,
} from './cultural-interactions';
import '@/app/cultural-gifts.css';
import DarumaGift from './daruma-gift';
import type { DarumaProgress, DarumaPupil } from '@/lib/daruma';

export type CulturalGiftArtworkProps = {
  country: Country;
  giftType?: GiftType;
  design: Omit<Design, 'artPrompt'>;
  name: string;
  locale: Locale;
  art?: string | null;
  audio?: string | null;
  language?: string;
  format?: SavedGift['format'];
  onError?: () => void;
  daruma?: DarumaProgress;
  onDarumaComplete?: (image: Blob, pupil: DarumaPupil) => Promise<void>;
  disabled?: boolean;
};
/** One media renderer is used immediately after creation and in both collections. */
export function CulturalGiftArtwork({
  country,
  giftType,
  design,
  name,
  locale,
  art,
  audio,
  language,
  format,
  onError,
  daruma,
  onDarumaComplete,
  disabled,
}: CulturalGiftArtworkProps) {
  const kind = resolveGiftType(country, giftType),
    legacy = giftType === undefined;
  const captionBlob = useMemo(
      () =>
        design.lyrics
          ? new Blob(
              [
                'WEBVTT\n\n00:00.000 --> 00:30.000\n' +
                  design.lyrics.replaceAll('-->', '→') +
                  '\n',
              ],
              { type: 'text/vtt' },
            )
          : null,
      [design.lyrics],
    ),
    captions = useObjectURL(captionBlob);
  const props = { art: art || '', design, name, locale, audio, language };
  const song = kind === 'calypso' && !!design.song;
  const oldMusic = legacy && country === 'trinidad' && !!design.music && !song;
  const handlesAudio =
    song ||
    oldMusic ||
    kind === 'robber' ||
    kind === 'bagpipe' ||
    kind === 'steelpan';
  return (
    <div
      className={
        'art-result cultural-gift-artwork cultural-kind-' +
        kind +
        (kind === 'kanji' ? ' kanji-gallery' : '')
      }
      onError={onError}
    >
      {song ? (
        <CarnivalSong
          name={name}
          design={design}
          locale={locale}
          src={audio || undefined}
          cover={art || undefined}
        />
      ) : oldMusic ? (
        <MusicGift recipe={design.music!} locale={locale} />
      ) : art ? (
        kind === 'daruma' ? (
          <DarumaGift
            key={art}
            src={art}
            locale={locale}
            progress={daruma}
            onComplete={onDarumaComplete}
            disabled={disabled}
          />
        ) : kind === 'bagpipe' ? (
          <BagpipeArtwork {...props} />
        ) : kind === 'steelpan' ? (
          <SteelpanArtwork {...props} />
        ) : kind === 'mehndi' ? (
          <MehndiArtwork {...props} />
        ) : kind === 'sari' || kind === 'talavera' ? (
          <SariArtwork {...props} giftType={kind} />
        ) : kind === 'kaavad' &&
          (giftType === 'kaavad' || format === 'kaavad-v1') ? (
          <KaavadArtwork {...props} />
        ) : kind === 'bollywood' ? (
          <BollywoodArtwork {...props} />
        ) : kind === 'loteria' ? (
          <LoteriaArtwork {...props} />
        ) : kind === 'moko' ? (
          <MokoArtwork {...props} />
        ) : kind === 'robber' ? (
          <RobberArtwork {...props} />
        ) : (
          <img
            className="cultural-picture"
            src={art}
            alt={design.title || messages[locale].artAlt}
          />
        )
      ) : null}
      {audio && !handlesAudio && (
        <audio controls preload="none" src={audio} aria-label={design.title}>
          <track
            kind="captions"
            src={captions || undefined}
            srcLang={language || locale}
            label={messages[locale].giftLanguage}
            default
          />
        </audio>
      )}
    </div>
  );
}
