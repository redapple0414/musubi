import { APIError } from './server-ai';
import { alebrijeLikeness } from './alebrije-photo';
// Only explicitly enabled, bounded, locally re-encoded JPEGs may reach a provider.
export function photoInput(data: { photo?: unknown; usePhoto?: unknown }) {
  if (data.usePhoto !== true || data.photo == null) return null;
  if (
    typeof data.photo !== 'string' ||
    data.photo.length > 800023 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.photo)
  )
    throw new APIError('Please choose a valid photo.', 400, 'photo');
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(data.photo.split(',')[1]), (c) =>
      c.charCodeAt(0),
    );
  } catch {
    throw new APIError('Please choose a valid photo.', 400, 'photo');
  }
  if (
    bytes.length < 4 ||
    bytes.length > 600000 ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes[2] !== 255
  )
    throw new APIError('Please choose a valid photo.', 400, 'photo');
  return {
    url: data.photo,
    blob: new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }),
  };
}
export const photoDirection = `PHOTO REFERENCE: When a photo is attached, use only directly visible features such as hair shape, glasses, smile, clothing colors and visible accessories. Never identify the person or infer ethnicity, nationality, religion, health, gender, personality or attractiveness. JAPAN: use visible light/dark balance and the contour rhythm as subtle brush-composition inspiration; retain ONLY black calligraphy and one red place seal, no portrait. SCOTLAND: use clothing colors and visible repeated shapes to enrich the palette, while both people's likes still lead. INDIA: make a recognizable stylized illustrated protagonist inspired by the photographed face, hairstyle, glasses and outfit, consistent across all three Kaavad panels. MEXICO: ${alebrijeLikeness} TRINIDAD: a friendly lyric may refer to a visible accessory or clothing color, no personality inference. Explain the specific visible contribution briefly in recipientStory. Without an attached photo, photoColors are colors only; never claim to see a face.`;
