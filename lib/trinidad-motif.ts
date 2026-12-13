export function nameMotif(name: string) {
  const scale = [60, 62, 64, 67, 69, 72, 74, 76];
  return Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
      name.normalize('NFKC'),
    ),
  )
    .map((s) => s.segment)
    .filter((c) => /[\p{L}\p{N}]/u.test(c))
    .slice(0, 8)
    .map((char) => {
      let hash = 2166136261;
      for (const c of char.toLocaleUpperCase('en')) {
        hash ^= c.codePointAt(0)!;
        hash = Math.imul(hash, 16777619);
      }
      const midi = scale[(hash >>> 0) % scale.length];
      return {
        char,
        midi,
        label:
          ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][
            midi % 12
          ] +
          (Math.floor(midi / 12) - 1),
      };
    });
}
export const panNotes = [
  { midi: 60, label: 'C4' },
  { midi: 62, label: 'D4' },
  { midi: 64, label: 'E4' },
  { midi: 67, label: 'G4' },
  { midi: 69, label: 'A4' },
  { midi: 72, label: 'C5' },
  { midi: 74, label: 'D5' },
  { midi: 76, label: 'E5' },
] as const;
export function panTimeline(name: string, giver = '') {
  const named = nameMotif(name),
    motif = named.length ? named : [{ char: '·', midi: 60, label: 'C4' }],
    reply = (
      nameMotif(giver || name).length ? nameMotif(giver || name) : motif
    ).slice(0, 2);
  return [
    ...motif.map((note, index) => ({
      at: 0.15 + (index * 4.25) / motif.length,
      midi: note.midi,
      index,
      part: 'name' as const,
    })),
    ...motif.map((note, index) => ({
      at: 4.65 + (index * 3.65) / motif.length,
      midi: note.midi,
      index,
      part: 'name' as const,
    })),
    ...reply.map((note, index) => ({
      at: 8.8 + index * 0.45,
      midi: note.midi,
      index: -1,
      part: 'giver' as const,
    })),
  ];
}
