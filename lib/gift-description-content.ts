import type { Design } from './gifts';
import type { TranslationKind } from './description-translation';

export type GiftDescription = Pick<
  Design,
  'recipientStory' | 'giverStory' | 'reading' | 'meaning' | 'alebrijeMeaning'
>;

/** Readings are phonetic segments; artwork color hex values stay untouched. */
export function descriptionSegments(design: GiftDescription): string[] {
  const values = [
    design.reading,
    design.recipientStory,
    design.giverStory,
    design.meaning,
  ];
  const meaning = design.alebrijeMeaning;
  if (meaning) {
    for (const color of meaning.colors) values.push(color.name, color.reason);
    for (const animal of meaning.animals)
      values.push(animal.animal, animal.feature, animal.reason);
    for (const motif of meaning.motifs)
      values.push(motif.element, motif.meaning);
    values.push(meaning.personalConnection);
  }
  return values.filter((text) => typeof text === 'string' && text.trim());
}

export function descriptionSegmentKinds(
  design: GiftDescription,
): TranslationKind[] {
  return descriptionSegments(design).map((_, index) =>
    index === 0 && design.reading?.trim() ? 'reading' : 'description',
  );
}

export function replaceDescriptionSegments(
  design: GiftDescription,
  texts: string[],
): GiftDescription {
  if (
    texts.length !== descriptionSegments(design).length ||
    texts.some((text) => typeof text !== 'string' || !text.trim())
  )
    throw new Error('Incomplete description translation');
  let index = 0;
  const next = (original: string) =>
    typeof original === 'string' && original.trim()
      ? texts[index++]
      : original || '';
  const result: GiftDescription = {
    ...design,
    reading: next(design.reading),
    recipientStory: next(design.recipientStory),
    giverStory: next(design.giverStory),
    meaning: next(design.meaning),
  };
  if (design.alebrijeMeaning) {
    const original = design.alebrijeMeaning;
    result.alebrijeMeaning = {
      colors: original.colors.map((color) => ({
        ...color,
        name: next(color.name),
        reason: next(color.reason),
      })),
      animals: original.animals.map((animal) => ({
        animal: next(animal.animal),
        feature: next(animal.feature),
        reason: next(animal.reason),
      })),
      motifs: original.motifs.map((motif) => ({
        element: next(motif.element),
        meaning: next(motif.meaning),
      })),
      personalConnection: next(original.personalConnection),
    };
  }
  return result;
}
