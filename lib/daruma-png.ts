import { APIError } from './server-ai';
import { DARUMA_MAX_IMAGE_BYTES } from './daruma';
export function pngDimensions(bytes: Uint8Array) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 45 || signature.some((v, i) => bytes[i] !== v))
    throw new APIError('A complete PNG image is required.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint32(8) !== 13 ||
    String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR'
  )
    throw new APIError('Invalid PNG image.');
  const width = view.getUint32(16),
    height = view.getUint32(20);
  if (
    !width ||
    !height ||
    width > 4096 ||
    height > 4096 ||
    width * height > 10000000
  )
    throw new APIError('Unsupported PNG dimensions.');
  let offset = 8,
    hasData = false,
    hasEnd = false;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    if (length > bytes.length - offset - 12)
      throw new APIError('Invalid PNG image.');
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    if (type === 'IDAT') hasData = true;
    offset += length + 12;
    if (type === 'IEND') {
      if (length !== 0 || offset !== bytes.length)
        throw new APIError('Invalid PNG image.');
      hasEnd = true;
      break;
    }
  }
  if (!hasData || !hasEnd)
    throw new APIError('A complete PNG image is required.');
  return { width, height };
}

export function pngDataURL(raw: unknown) {
  const prefix = 'data:image/png;base64,';
  if (
    typeof raw !== 'string' ||
    !raw.startsWith(prefix) ||
    raw.length > Math.ceil((DARUMA_MAX_IMAGE_BYTES * 4) / 3) + prefix.length + 4
  )
    throw new APIError('A PNG image of at most 8 MB is required.');
  const encoded = raw.slice(prefix.length);
  if (!encoded || encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded))
    throw new APIError('Invalid PNG image.');
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
  } catch {
    throw new APIError('Invalid PNG image.');
  }
  if (bytes.length > DARUMA_MAX_IMAGE_BYTES)
    throw new APIError('A PNG image of at most 8 MB is required.', 413);
  return { bytes, ...pngDimensions(bytes) };
}
