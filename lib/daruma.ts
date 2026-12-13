/** Coordinates use the displayed image: x/y are image fractions; r is a width fraction. */
export type DarumaPupil = { x: number; y: number; r: number };
export type DarumaProgress = {
  status: 'fulfilled';
  pupil: DarumaPupil;
  fulfilledAt: number;
};
export const DARUMA_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const DARUMA_DEFAULT_PUPIL_RADIUS = 0.05;
function record(raw: unknown, keys: string[]) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid daruma details.');
  const value = raw as Record<string, unknown>;
  if (
    Object.keys(value).length !== keys.length ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new Error('Invalid daruma details.');
  return value;
}
export function normalizeDarumaPupil(raw: unknown): DarumaPupil {
  const value = record(raw, ['x', 'y', 'r']);
  for (const key of ['x', 'y', 'r'])
    if (typeof value[key] !== 'number' || !Number.isFinite(value[key]))
      throw new Error('Invalid pupil position.');
  const x = value.x as number,
    y = value.y as number,
    r = value.r as number;
  if (
    x < 0 ||
    x > 1 ||
    y <= 0 ||
    y >= 1 ||
    r < 0.002 ||
    r > 0.12 ||
    x - r < 0 ||
    x + r > 1
  )
    throw new Error('Invalid pupil position.');
  return { x, y, r };
}
export function normalizeDarumaProgress(
  raw: unknown,
  now = Date.now(),
): DarumaProgress | undefined {
  if (raw === undefined) return undefined;
  const value = record(raw, ['status', 'pupil', 'fulfilledAt']);
  if (
    value.status !== 'fulfilled' ||
    typeof value.fulfilledAt !== 'number' ||
    !Number.isSafeInteger(value.fulfilledAt) ||
    value.fulfilledAt <= 0 ||
    value.fulfilledAt > now + 300000
  )
    throw new Error('Invalid daruma progress.');
  return {
    status: 'fulfilled',
    pupil: normalizeDarumaPupil(value.pupil),
    fulfilledAt: value.fulfilledAt,
  };
}

export function isDarumaGift(raw: unknown): boolean {
  return (
    !!raw &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    (raw as { country?: unknown }).country === 'japan' &&
    (raw as { giftType?: unknown }).giftType === 'daruma'
  );
}
