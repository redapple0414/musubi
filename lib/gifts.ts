import { isSpokenLanguage } from './spoken-language';
import {
  cleanScottishConnection,
  findClan,
  normalizeClan,
  type ScottishConnection,
} from './scotland';
import type { MusicRecipe } from './music-gift';
import type { CarnivalSong } from './carnival-song';
import type { AlebrijeMeaning } from './alebrije-meaning';
import { isLocale, type Locale } from './i18n';
import { resolveGiftType, type GiftType } from './gift-types';
import type { PipeRecipe } from './scotland-pipe';
import type { SocialLink } from './social-links';
import type { SenderProfile } from './sender-profile';
import type { DarumaProgress } from './daruma';
export type Country = 'japan' | 'scotland' | 'india' | 'mexico' | 'trinidad';
export function isCountry(value: unknown): value is Country {
  return (
    typeof value === 'string' &&
    ['japan', 'scotland', 'india', 'mexico', 'trinidad'].includes(value)
  );
}
export type Input = {
  giftType?: GiftType;
  scottishConnection?: ScottishConnection;
  country: Country;
  name: string;
  likes: string;
  giver: string;
  giverLikes: string;
  wish: string;
  pronunciation: string;
  spokenLanguage?: string;
  colorA: string;
  colorB: string;
  colorC?: string;
  language?: Locale;
  meetingPlace?: string;
  recipientCountry?: string;
  photoColors?: string[];
  musicKind?: 'steelpan' | 'soca' | 'calypso' | 'rhythm';
  birthday?: string;
  timeOfDay?: 'morning' | 'night';
  dance?: 'sway' | 'jump';
};
export type Profile = {
  country: Country;
  name: string;
  likes?: string;
  bio?: string;
  homeCountry?: string;
  wish?: string;
  avatar?: string;
  socials?: SocialLink[];
};
export type DarumaPortrait = {
  eyebrows: string;
  eyes: string;
  forelock: string;
  nose: string;
  mouth: string;
  skin: string;
  glasses: string;
};
export type Design = {
  /** Private photo observations; never included in public gift metadata. */
  darumaPortrait?: DarumaPortrait;
  cards?: { title: string; clue: string }[];
  pipe?: PipeRecipe;
  pan?: { version: 1; duration: 10; giver: string };
  performance?: { version: 1; text: string; nickname?: string };
  culture?: { motifs: string[]; explanation: string; adaptation: string };
  alebrijeMeaning?: AlebrijeMeaning;
  scottishConnection?: ScottishConnection;
  song?: CarnivalSong;
  music?: MusicRecipe;
  title: string;
  subtitle: string;
  recipientStory: string;
  giverStory: string;
  artPrompt: string;
  kanji: string;
  reading: string;
  meaning: string;
  nickname: string;
  lyrics: string;
  colors: string[];
};
export type SavedGift = {
  id: string;
  created: number;
  input: Input;
  design: Design;
  image?: Blob;
  audio?: Blob;
  format?: 'kaavad-v1';
  sharedId?: string;
  giverProfile?: SenderProfile;
  giverSocials?: SocialLink[];
  encounterId?: string;
  daruma?: DarumaProgress;
  darumaOriginalImage?: Blob;
  /** Private sync cache markers; never part of a shared gift or generation input. */
  backupRevision?: number;
  backupFingerprint?: string;
};
export const gifts = [
  { id: 'japan' as const, source: 'https://www.kanjipedia.jp/' },
  { id: 'scotland' as const, source: 'https://www.tartanregister.gov.uk/FAQ' },
  {
    id: 'india' as const,
    source: 'https://collection.qagoma.qld.gov.au/page/kaavad-makers',
  },
  {
    id: 'mexico' as const,
    source: 'https://www.gob.mx/sep/acciones-y-programas/pedro-linares-lopez',
  },
  {
    id: 'trinidad' as const,
    source: 'https://www.nalis.gov.tt/resources/tt-content-guide/calypso/',
  },
];
export function hash(text: string) {
  let n = 2166136261;
  for (const c of text.normalize('NFKC')) {
    n ^= c.codePointAt(0)!;
    n = Math.imul(n, 16777619);
  }
  return n >>> 0;
}
// Even thread counts keep the two-over-two twill balanced. Each name has the
// same visual share, regardless of length; the largest remainder is stable.
function threadAllocation(weights: number[], total: number) {
  const available = total / 2 - weights.length;
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((weight) => (weight / sum) * available);
  const counts = raw.map((value) => Math.floor(value) + 1);
  const order = raw
    .map((value, index) => ({ index, remainder: value % 1 }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  const left = total / 2 - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left; i++) counts[order[i].index]++;
  return counts.map((count) => count * 2);
}
export function nameThreadBands(name: string) {
  const normalized = name.normalize('NFKC').trim();
  const letters = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
      normalized,
    ),
    (part) => part.segment,
  ).filter((letter) => !/^\s+$/u.test(letter));
  const pieces = letters.slice(0, 8).map((char) => ({ char, seed: char }));
  if (letters.length > 8)
    pieces.push({ char: '…', seed: letters.slice(8).join('') });
  // The end mark lets even a one-letter name make a recognisable rhythm.
  pieces.push({ char: '·', seed: normalized + '|end' });
  const counts = threadAllocation(
    pieces.map(({ seed }) => 2 + (hash(seed) % 13)),
    64,
  );
  return pieces.map(({ char }, index) => ({ char, count: counts[index] }));
}
export function sett(input: Input) {
  const connection = input.scottishConnection;
  if (connection?.weave === 'personal-v2') {
    const modern = input.giftType === 'tartan';
    const hasEnteredConnection =
      modern && !!(connection.surname?.trim() || connection.region?.trim());
    const supporting = input.colorC || '#e9d7aa';
    const nameBands = (name: string, color: string, source: string) =>
      nameThreadBands(name).flatMap((band, index, bands) => [
        { color, count: band.count, source },
        ...(index < bands.length - 1
          ? [{ color: supporting, count: 2, source: 'separator' }]
          : []),
      ]);
    const chosen = connection.clan?.trim();
    const clan = chosen ? findClan(chosen) : undefined;
    const palette = chosen
      ? clan?.palette || ['#233536', supporting]
      : hasEnteredConnection
        ? [supporting, input.colorA, input.colorB]
        : [supporting];
    const seed = [
      normalizeClan(clan?.name || chosen || ''),
      connection.surname || '',
      connection.region || '',
    ].join('|');
    const lineColors = chosen
      ? Array.from(
          { length: Math.max(6, palette.length) },
          (_, i) => palette[i % palette.length],
        )
      : hasEnteredConnection
        ? Array.from(
            { length: 4 },
            (_, i) => palette[(hash(seed) >>> (i * 8)) % palette.length],
          )
        : palette;
    const counts = threadAllocation(
      lineColors.map((_, i) => 2 + (hash(seed + '|' + i) % 13)),
      chosen ? 24 : 8,
    );
    const fineLines = lineColors.map((color, index) => ({
      color,
      count: counts[index],
      source: 'connection',
    }));
    const place = modern ? input.meetingPlace?.normalize('NFKC').trim() : '';
    // Four even threads keep long names dominant while place changes the fine rhythm.
    const placeSeed = hash(place || '');
    const placeLines = place
      ? (placeSeed % 2 ? [4] : [2, 2]).map((count, index) => ({
          color: [supporting, input.colorA, input.colorB][
            (placeSeed >>> (index * 4)) % 3
          ],
          count,
          source: 'place',
        }))
      : [];
    const actualGiver = input.giver.trim();
    const secondName = modern && !actualGiver ? input.name : input.giver;
    const secondSource = modern && !actualGiver ? 'recipient' : 'giver';
    const split = Math.ceil(fineLines.length / 2);
    const half = [
      ...fineLines.slice(0, split),
      ...nameBands(input.name, input.colorA, 'recipient'),
      ...fineLines.slice(split),
      ...placeLines,
      ...nameBands(secondName, input.colorB, secondSource),
    ];
    return [...half, ...[...half].reverse()];
  }
  const parts = [
    input.name.trim(),
    input.giver.trim(),
    connection?.surname?.trim(),
    connection?.clan?.trim(),
    connection?.region?.trim(),
  ].filter(Boolean);
  const n = hash(parts.join('|'));
  if (connection?.weave === 'clan-v1' && connection.clan?.trim()) {
    const clan = findClan(connection.clan);
    const base = clan?.palette || [input.colorA, '#233536', input.colorB];
    const clanSeed = hash(normalizeClan(clan?.name || connection.clan));
    // A new composition: sourced clan colours form broad bands; both people's
    // colours remain distinct accent threads. No historical sett is reproduced.
    const foundation = base.map((color, i) => ({
      color,
      count:
        14 +
        ((clanSeed >>> ((i * 5) % 24)) & 7) * 2 +
        ((n >>> ((i * 4 + 16) % 28)) & 3) * 2,
    }));
    const accents = [
      { color: input.colorA, count: 4 + (n & 7) * 2 },
      { color: input.colorC || '#e9d7aa', count: 2 + ((n >>> 7) & 3) * 2 },
      { color: input.colorB, count: 4 + ((n >>> 13) & 7) * 2 },
    ];
    const half = [
      ...foundation.slice(0, 2),
      ...accents,
      ...foundation.slice(2),
    ];
    return [...half, ...half.slice(1, -1).reverse()];
  }
  const colors = [
    input.colorA,
    input.colorC || '#e9d7aa',
    input.colorB,
    '#233536',
  ];
  return Array.from({ length: 8 }, (_, i) => ({
    color: colors[i % 4],
    count: 4 + ((n >>> (i * 3)) & 7) * 2,
  }));
}
export function validateInput(raw: unknown): Input {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid gift details');
  const v = raw as Record<string, unknown>;
  if (!gifts.some((g) => g.id === v.country))
    throw new Error('Invalid country');
  const selectedType = resolveGiftType(v.country as Country, v.giftType);
  const field = (key: string, max: number, required = false) => {
    const value = v[key];
    if (value !== undefined && typeof value !== 'string')
      throw new Error('Invalid ' + key);
    const s = ((value as string) || '').trim();
    if (s.length > max || (required && !s)) throw new Error('Invalid ' + key);
    return s;
  };
  const color = (key: string, fallback: string) => {
    const s = field(key, 7) || fallback;
    if (!/^#[a-fA-F0-9]{6}$/.test(s)) throw new Error('Invalid color');
    return s;
  };
  if (v.spokenLanguage !== undefined && !isSpokenLanguage(v.spokenLanguage))
    throw new Error('Invalid spoken language');
  if (v.language !== undefined && !isLocale(v.language))
    throw new Error('Invalid language');
  if (
    v.photoColors !== undefined &&
    (!Array.isArray(v.photoColors) ||
      v.photoColors.length > 3 ||
      !v.photoColors.every(
        (x) => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x),
      ))
  )
    throw new Error('Invalid photo colors');
  return {
    country: v.country as Country,
    ...(v.giftType !== undefined ? { giftType: selectedType } : {}),
    ...(v.country === 'scotland' && v.scottishConnection !== undefined
      ? { scottishConnection: cleanScottishConnection(v.scottishConnection) }
      : {}),
    musicKind:
      v.musicKind === 'steelpan' ||
      v.musicKind === 'soca' ||
      v.musicKind === 'rhythm'
        ? v.musicKind
        : 'calypso',
    birthday: /^\d{4}-\d{2}-\d{2}$/.test(field('birthday', 10))
      ? field('birthday', 10)
      : '',
    timeOfDay: v.timeOfDay === 'night' ? 'night' : 'morning',
    dance: v.dance === 'jump' ? 'jump' : 'sway',
    name: field('name', 60, true),
    giver: field('giver', 60),
    likes: field('likes', 150),
    giverLikes: field('giverLikes', 150),
    wish: field('wish', 150),
    pronunciation: field('pronunciation', 80),
    ...(isSpokenLanguage(v.spokenLanguage)
      ? { spokenLanguage: v.spokenLanguage }
      : {}),
    meetingPlace: field('meetingPlace', 150),
    recipientCountry: field('recipientCountry', 80),
    photoColors: v.photoColors as string[] | undefined,
    language: isLocale(v.language) ? v.language : 'en',
    colorA: color('colorA', '#276269'),
    colorB: color('colorB', '#bf8837'),
    colorC: color('colorC', '#e9d7aa'),
  };
}
