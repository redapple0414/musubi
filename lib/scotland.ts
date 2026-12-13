import catalogue from './clan-catalogue.json';
export type ScottishConnection = {
  surname?: string;
  clan?: string;
  region?: string;
  weave?: 'clan-v1' | 'personal-v2';
};
export type ClanConnection = {
  name: string;
  aliases: string[];
  source: string;
  recordLabel?: string;
  palette?: string[];
};
// Names: Standing Council of Scottish Chiefs. Reference colours: approximate
// public Register image colours, not dye specifications or historic threadcounts.
export const clanConnections: ClanConnection[] = catalogue;
export function normalizeClan(value: string) {
  return value.normalize('NFKC').trim().toLocaleLowerCase('en');
}
export function findClan(surname: string) {
  const normalized = normalizeClan(surname);
  return clanConnections.find(
    (entry) =>
      normalizeClan(entry.name) === normalized ||
      entry.aliases.some((alias) => normalizeClan(alias) === normalized),
  );
}
export function cleanScottishConnection(raw: unknown): ScottishConnection {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid Scottish connection');
  const data = raw as Record<string, unknown>;
  const result: ScottishConnection = {};
  if (data.weave !== undefined) {
    if (data.weave !== 'clan-v1' && data.weave !== 'personal-v2')
      throw new Error('Invalid weave version');
    result.weave = data.weave;
  }
  for (const field of ['surname', 'clan', 'region'] as const) {
    if (data[field] === undefined) continue;
    if (typeof data[field] !== 'string' || data[field].length > 80)
      throw new Error('Invalid Scottish connection');
    const value = data[field].trim();
    if (value) result[field] = value;
  }
  return result;
}
