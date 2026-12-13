import reference from './daruma-style-reference-data.json';

let cachedReference: Blob | undefined;

/** A bundled construction example, never evidence of the recipient's appearance. */
export function darumaStyleReference(): Blob {
  if (cachedReference) return cachedReference;
  if (reference.mimeType !== 'image/webp' || !reference.base64)
    throw new Error('The bundled daruma style reference is unavailable.');

  const decoded = atob(reference.base64);
  const bytes = Uint8Array.from(decoded, (character) =>
    character.charCodeAt(0),
  );
  if (
    bytes.length < 12 ||
    ![82, 73, 70, 70].every((value, index) => bytes[index] === value) ||
    ![87, 69, 66, 80].every((value, index) => bytes[index + 8] === value)
  )
    throw new Error('The bundled daruma style reference is invalid.');

  cachedReference = new Blob([bytes], { type: 'image/webp' });
  return cachedReference;
}
