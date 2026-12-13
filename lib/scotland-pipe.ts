export type PipeRecipe = {
  version: 1;
  duration: number;
  letters: { letter: string; label: string; midi: number }[];
  notes: {
    letterIndex: number;
    start: number;
    duration: number;
    midi: number;
  }[];
};
const scale = [
  { label: 'Low G', midi: 67 },
  { label: 'Low A', midi: 69 },
  { label: 'B', midi: 71 },
  { label: 'C', midi: 73 },
  { label: 'D', midi: 74 },
  { label: 'E', midi: 76 },
  { label: 'F', midi: 78 },
  { label: 'High G', midi: 79 },
  { label: 'High A', midi: 81 },
];
/** The mapping is a modern musubi invention; note labels follow piping convention. */
export function makePipeRecipe(name: string): PipeRecipe {
  const chars = Array.from(name.normalize('NFC'))
    .filter((c) => /[\p{L}\p{N}]/u.test(c))
    .slice(0, 60);
  if (!chars.length) chars.push('·');
  const letters = chars.map((letter) => {
    const key = letter.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(),
      latin = /^[a-z]$/.test(key);
    const value = latin
      ? key.charCodeAt(0) - 97
      : Array.from(key).reduce((sum, c) => sum + c.codePointAt(0)!, 0);
    return { letter, ...scale[value % scale.length] };
  });
  const count =
      letters.length < 8
        ? letters.length * Math.ceil(8 / letters.length)
        : letters.length,
    duration = 10,
    step = 8.7 / count;
  return {
    version: 1,
    duration,
    letters,
    notes: Array.from({ length: count }, (_, i) => ({
      letterIndex: i % letters.length,
      midi: letters[i % letters.length].midi,
      start: 0.45 + i * step,
      duration: step,
    })),
  };
}
export function validPipeRecipe(value: unknown): value is PipeRecipe {
  if (!value || typeof value !== 'object') return false;
  const v = value as PipeRecipe;
  return (
    v.version === 1 &&
    v.duration === 10 &&
    Array.isArray(v.letters) &&
    v.letters.length > 0 &&
    v.letters.length <= 60 &&
    v.letters.every(
      (l) =>
        typeof l.letter === 'string' &&
        l.letter.length <= 8 &&
        typeof l.label === 'string' &&
        scale.some((n) => n.midi === l.midi && n.label === l.label),
    ) &&
    Array.isArray(v.notes) &&
    v.notes.length > 0 &&
    v.notes.length <= 120 &&
    v.notes.every(
      (n) =>
        Number.isInteger(n.letterIndex) &&
        n.letterIndex >= 0 &&
        n.letterIndex < v.letters.length &&
        n.midi === v.letters[n.letterIndex].midi &&
        Number.isFinite(n.start) &&
        n.start >= 0 &&
        n.start < 10 &&
        Number.isFinite(n.duration) &&
        n.duration > 0 &&
        n.start + n.duration <= 10,
    )
  );
}
/** Bounded mono PCM WAV; no network, licensed sample, voice cloning or paid music API. */
export function renderPipeWav(recipe: PipeRecipe): Blob {
  if (!validPipeRecipe(recipe)) throw Error('Invalid name melody');
  const rate = 22050,
    frames = rate * 10,
    bytes = new ArrayBuffer(44 + frames * 2),
    view = new DataView(bytes);
  const word = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  word(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, frames * 2, true);
  let noteIndex = 0;
  for (let i = 0; i < frames; i++) {
    const time = i / rate;
    while (
      noteIndex + 1 < recipe.notes.length &&
      time >= recipe.notes[noteIndex + 1].start
    )
      noteIndex++;
    const note = recipe.notes[noteIndex],
      within = time - note.start,
      frequency = 440 * 2 ** ((note.midi - 69) / 12),
      tau = 2 * Math.PI;
    let melody = 0;
    if (within >= 0 && within <= note.duration) {
      const envelope = Math.min(
        1,
        within / 0.012,
        (note.duration - within) / 0.012,
      );
      melody =
        (Math.sin(tau * frequency * time) +
          0.23 * Math.sin(tau * frequency * 3 * time) +
          0.11 * Math.sin(tau * frequency * 5 * time)) *
        0.27 *
        Math.max(0, envelope);
    }
    const drones =
      (Math.sin(tau * 110 * time) + 0.33 * Math.sin(tau * 330 * time)) * 0.045 +
      Math.sin(tau * 220 * time) * 0.033 +
      Math.sin(tau * 220.15 * time) * 0.028;
    const fade = Math.max(0, Math.min(1, time / 0.08, (10 - time) / 0.35));
    const sample = Math.max(-1, Math.min(1, (melody + drones) * fade));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
