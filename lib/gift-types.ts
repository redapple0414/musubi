/** Supported types, including historical gifts that keep their original renderer. */
export const giftTypesByCountry = {
  japan: ['kanji', 'kamon', 'kimono', 'ukiyoe', 'daruma', 'creature'],
  scotland: ['tartan', 'bagpipe', 'illumination', 'luckenbooth'],
  india: ['mehndi', 'sari', 'kaavad', 'bollywood'],
  mexico: [
    'alebrije',
    'talavera',
    'lucha',
    'loteria',
    'papelpicado',
    'calavera',
  ],
  trinidad: ['calypso', 'steelpan', 'moko', 'robber'],
} as const;
export type GiftCountry = keyof typeof giftTypesByCountry;
export type GiftType = (typeof giftTypesByCountry)[GiftCountry][number];
/** Current choices exclude retired types without invalidating saved gifts or links. */
export const creationGiftTypesByCountry = {
  ...giftTypesByCountry,
  mexico: ['alebrije', 'talavera', 'lucha', 'calavera', 'papelpicado'],
  trinidad: ['calypso', 'moko', 'steelpan', 'robber'],
} as const;
export function isCreationGiftType(
  country: GiftCountry,
  raw: unknown,
): raw is GiftType {
  return (
    typeof raw === 'string' &&
    Object.hasOwn(creationGiftTypesByCountry, country) &&
    (creationGiftTypesByCountry[country] as readonly string[]).includes(raw)
  );
}
export function isGiftType(raw: unknown): raw is GiftType {
  return (
    typeof raw === 'string' &&
    Object.values(giftTypesByCountry).some((types) =>
      (types as readonly string[]).includes(raw),
    )
  );
}
export const defaultGiftTypesByCountry = {
  japan: 'kanji',
  scotland: 'tartan',
  india: 'kaavad',
  mexico: 'alebrije',
  trinidad: 'calypso',
} as const;
export function resolveGiftType(country: GiftCountry, raw?: unknown): GiftType {
  if (!Object.hasOwn(giftTypesByCountry, country))
    throw new Error('Invalid gift country');
  const types: readonly GiftType[] = giftTypesByCountry[country];
  if (raw === undefined) return defaultGiftTypesByCountry[country];
  if (typeof raw !== 'string' || !(types as readonly string[]).includes(raw))
    throw new Error('Invalid gift type for this country');
  return raw as GiftType;
}
export function usesGiftPhoto(kind: GiftType) {
  return [
    'ukiyoe',
    'daruma',
    'creature',
    'kaavad',
    'bollywood',
    'alebrije',
    'lucha',
    'loteria',
    'calavera',
    'moko',
    'robber',
  ].includes(kind);
}
export function giftAudioKind(
  kind: GiftType,
): 'calypso' | 'robber' | undefined {
  return kind === 'calypso' || kind === 'robber' ? kind : undefined;
}
export function giftArtSize(
  kind: GiftType,
): '1024x1024' | '1024x1536' | '1536x1024' {
  if (kind === 'kaavad' || kind === 'papelpicado') return '1536x1024';
  return [
    'kamon',
    'kimono',
    'bagpipe',
    'illumination',
    'luckenbooth',
    'mehndi',
    'sari',
    'talavera',
    'loteria',
    'calypso',
    'steelpan',
  ].includes(kind)
    ? '1024x1024'
    : '1024x1536';
}
