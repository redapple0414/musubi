// The provider returns audio without alignment data. These character-weighted
// sentence highlights indicate progress; they are not word-level subtitles.
export function speechChunks(text: string): string[] {
  return Array.from(
    new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(
      text.trim(),
    ),
  )
    .map((part) => part.segment.trim())
    .filter(Boolean);
}
export function speechHighlight(
  chunks: readonly string[],
  time: number,
  duration: number,
): number {
  if (
    !chunks.length ||
    !Number.isFinite(time) ||
    !Number.isFinite(duration) ||
    time < 0 ||
    duration <= 0
  )
    return -1;
  const weights = chunks.map((chunk) => Math.max(1, Array.from(chunk).length)),
    total = weights.reduce((sum, n) => sum + n, 0),
    position = Math.min(0.999999, Math.max(0, time / duration)) * total;
  let through = 0;
  for (let index = 0; index < weights.length; index++) {
    through += weights[index];
    if (position < through) return index;
  }
  return weights.length - 1;
}
