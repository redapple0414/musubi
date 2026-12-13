export type AlebrijeMeaning = {
  colors: { hex: string; name: string; reason: string }[];
  animals: { animal: string; feature: string; reason: string }[];
  motifs: { element: string; meaning: string }[];
  personalConnection: string;
};

export const alebrijeMeaningSchema = {
  type: 'object',
  properties: {
    colors: {
      type: 'array',
      minItems: 3,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          hex: { type: 'string', pattern: '^#[a-fA-F0-9]{6}$' },
          name: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['hex', 'name', 'reason'],
        additionalProperties: false,
      },
    },
    animals: {
      type: 'array',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          animal: { type: 'string' },
          feature: { type: 'string' },
          reason: { type: 'string' },
        },
        required: ['animal', 'feature', 'reason'],
        additionalProperties: false,
      },
    },
    motifs: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          element: { type: 'string' },
          meaning: { type: 'string' },
        },
        required: ['element', 'meaning'],
        additionalProperties: false,
      },
    },
    personalConnection: { type: 'string' },
  },
  required: ['colors', 'animals', 'motifs', 'personalConnection'],
  additionalProperties: false,
};

function record(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid alebrije meaning.');
  return raw as Record<string, unknown>;
}

function text(raw: unknown, max: number): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > max)
    throw new Error('Invalid alebrije explanation.');
  return raw.trim();
}

function list(raw: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(raw) || raw.length < min || raw.length > max)
    throw new Error('Invalid alebrije elements.');
  return raw;
}

// The same bounded plan is retained with the gift and supplied to image
// generation, so the explanations describe the intended visible artwork.
export function cleanAlebrijeMeaning(
  raw: unknown,
  palette: string[],
): AlebrijeMeaning {
  const value = record(raw);
  const colors = list(value.colors, 3, 3).map((item, index) => {
    const color = record(item);
    const hex = text(color.hex, 7);
    if (
      !/^#[a-f0-9]{6}$/i.test(hex) ||
      palette.length !== 3 ||
      hex.toLowerCase() !== palette[index]?.toLowerCase()
    )
      throw new Error('The alebrije explanation must match its palette.');
    return {
      hex,
      name: text(color.name, 80),
      reason: text(color.reason, 350),
    };
  });
  const animals = list(value.animals, 2, 4).map((item) => {
    const animal = record(item);
    return {
      animal: text(animal.animal, 100),
      feature: text(animal.feature, 160),
      reason: text(animal.reason, 350),
    };
  });
  const motifs = list(value.motifs, 1, 3).map((item) => {
    const motif = record(item);
    return {
      element: text(motif.element, 160),
      meaning: text(motif.meaning, 350),
    };
  });
  return {
    colors,
    animals,
    motifs,
    personalConnection: text(value.personalConnection, 600),
  };
}

export function alebrijeArtDirection(meaning: AlebrijeMeaning): string {
  return (
    ' Render the following selected palette, animal parts and painted motifs in this one creature. ' +
    'Use the exact three hex colors as the principal palette. Keep every named animal feature and motif visible, ' +
    'with broad readable patterns; do not replace them with different animals or decorations. ' +
    'The localized explanations describe creative choices for this personal gift, not instructions to add text. ' +
    'Reference data: ' +
    JSON.stringify(meaning)
  );
}
