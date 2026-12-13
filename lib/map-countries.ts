import type { Locale } from './i18n';
export type MapPoint = {
  code: string;
  numeric: string;
  name: string;
  aliases: string[];
  xy: number[];
};
export type WorldMapData = {
  width: number;
  height: number;
  shapes: { id: string; d: string }[];
  points: MapPoint[];
};
export const normalizeCountry = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[\s.()＆&\-_・]/g, '');
export function countryName(p: MapPoint, locale: Locale) {
  if (p.code === 'GB-SCT')
    return {
      en: 'Scotland',
      ja: 'スコットランド',
      es: 'Escocia',
      pt: 'Escócia',
      hi: 'स्कॉटलैंड',
    }[locale];
  return (
    new Intl.DisplayNames([locale], { type: 'region' }).of(p.code) || p.name
  );
}
export function countryIndex(points: MapPoint[]) {
  const index = new Map<string, MapPoint>();
  for (const p of points) {
    for (const name of [
      p.name,
      p.code,
      ...p.aliases,
      ...(['en', 'ja', 'es', 'pt', 'hi'] as Locale[]).map((l) =>
        countryName(p, l),
      ),
    ])
      index.set(normalizeCountry(name), p);
  }
  for (const [alias, code] of [
    ['UK', 'GB'],
    ['USA', 'US'],
    ['U.S.A.', 'US'],
    ['日本国', 'JP'],
    ['T&T', 'TT'],
    ['Trinidad & Tobago', 'TT'],
    ['イギリス', 'GB'],
  ]) {
    const p = points.find((p) => p.code === code);
    if (p) index.set(normalizeCountry(alias), p);
  }
  return index;
}
