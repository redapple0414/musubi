import { normalizeProfileLikes, safeProfileLikes } from './profile-likes';

/** A small snapshot of the sender's introduction, separate from the gift prompt. */
export type SenderProfile = { bio?: string; avatar?: string; likes?: string };

export const MAX_PROFILE_BIO_LENGTH = 300;
export const MAX_PROFILE_AVATAR_LENGTH = 25_000;
export const PROFILE_AVATAR_SIDE = 128;
const JPEG_PREFIX = 'data:image/jpeg;base64,';

export class SenderProfileError extends Error {
  readonly field: 'bio' | 'avatar' | 'likes' | 'profile';
  constructor(field: 'bio' | 'avatar' | 'likes' | 'profile') {
    super('Invalid sender profile.');
    this.name = 'SenderProfileError';
    this.field = field;
  }
}

/** Canvas encoders may add their own ICC/EXIF blocks. Remove them before storage. */
export function prepareProfileAvatar(raw: unknown): string | undefined {
  if (
    typeof raw !== 'string' ||
    raw.length > 100_000 ||
    !raw.startsWith(JPEG_PREFIX)
  )
    return undefined;
  const encoded = raw.slice(JPEG_PREFIX.length);
  if (!encoded || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    return undefined;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(encoded), (character) =>
      character.charCodeAt(0),
    );
  } catch {
    return undefined;
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset < bytes.length) {
    const start = offset;
    if (bytes[offset++] !== 0xff) return undefined;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (offset + 2 > bytes.length) return undefined;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return undefined;
    offset += length;
    if (marker === 0xda) {
      parts.push(bytes.subarray(start));
      const clean =
        JPEG_PREFIX +
        btoa(
          parts
            .map((part) =>
              Array.from(part, (byte) => String.fromCharCode(byte)).join(''),
            )
            .join(''),
        );
      return isProfileAvatar(clean) ? clean : undefined;
    }
    // Keep JFIF APP0 and structural image segments. APP1-15 and comments go away.
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) continue;
    if (![0xe0, 0xdb, 0xc0, 0xc2, 0xc4, 0xdd].includes(marker))
      return undefined;
    parts.push(bytes.subarray(start, offset));
  }
  return undefined;
}

/** Only small, square JPEGs are accepted; arbitrary remote and SVG URLs never render. */
export function isProfileAvatar(raw: unknown): raw is string {
  if (
    typeof raw !== 'string' ||
    raw.length > MAX_PROFILE_AVATAR_LENGTH ||
    !raw.startsWith(JPEG_PREFIX)
  )
    return false;
  const encoded = raw.slice(JPEG_PREFIX.length);
  if (!encoded || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    return false;
  let bytes: Uint8Array;
  try {
    const decoded = atob(encoded);
    bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  } catch {
    return false;
  }
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2;
  let frame = false;
  let scan = false;
  while (offset < bytes.length) {
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) return frame && scan && offset === bytes.length;
    // Canvas emits image data without EXIF, comments or other user metadata.
    if (![0xe0, 0xdb, 0xc0, 0xc2, 0xc4, 0xdd, 0xda].includes(marker))
      return false;
    if (offset + 2 > bytes.length) return false;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return false;
    if (marker === 0xc0 || marker === 0xc2) {
      if (frame || length < 8 || bytes[offset + 2] !== 8) return false;
      const height = bytes[offset + 3] * 256 + bytes[offset + 4];
      const width = bytes[offset + 5] * 256 + bytes[offset + 6];
      const components = bytes[offset + 7];
      if (
        width !== height ||
        ![128, 256].includes(width) ||
        ![1, 3].includes(components) ||
        length !== 8 + 3 * components
      )
        return false;
      frame = true;
    }
    offset += length;
    if (marker === 0xda) {
      if (!frame) return false;
      scan = true;
      // Skip entropy data, including escaped 0xff bytes and restart markers.
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset++;
          continue;
        }
        const next = bytes[offset + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          offset += 2;
          continue;
        }
        break;
      }
    }
  }
  return false;
}

function normalizeBio(raw: unknown): string | undefined {
  if (raw == null || raw === '') return undefined;
  if (typeof raw !== 'string') throw new SenderProfileError('bio');
  const bio = raw.replace(/\r\n?/g, '\n').trim();
  /* oxlint-disable eslint/no-control-regex -- Reject non-text control characters. */
  if (
    bio.length > MAX_PROFILE_BIO_LENGTH ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(bio)
  )
    throw new SenderProfileError('bio');
  /* oxlint-enable eslint/no-control-regex */
  return bio || undefined;
}

/** Strict API validation; absent fields keep older gifts and clients compatible. */
export function normalizeSenderProfile(
  raw: unknown,
): SenderProfile | undefined {
  if (raw == null) return undefined;
  if (typeof raw !== 'object' || Array.isArray(raw))
    throw new SenderProfileError('profile');
  const input = raw as Record<string, unknown>;
  const bio = normalizeBio(input.bio);
  let likes: string | undefined;
  try {
    likes = normalizeProfileLikes(input.likes);
  } catch {
    throw new SenderProfileError('likes');
  }
  const avatar =
    input.avatar == null || input.avatar === '' ? undefined : input.avatar;
  if (avatar !== undefined && !isProfileAvatar(avatar))
    throw new SenderProfileError('avatar');
  if (!bio && !avatar && !likes) return undefined;
  return {
    ...(bio ? { bio } : {}),
    ...(likes ? { likes } : {}),
    ...(avatar ? { avatar: avatar as string } : {}),
  };
}

/** Invalid legacy/local fields are omitted independently, without breaking a gift. */
export function safeSenderProfile(raw: unknown): SenderProfile | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const input = raw as Record<string, unknown>;
  let bio: string | undefined;
  try {
    bio = normalizeBio(input.bio);
  } catch {
    /* Skip invalid legacy text. */
  }
  const avatar = isProfileAvatar(input.avatar) ? input.avatar : undefined;
  const likes = safeProfileLikes(input.likes);
  return bio || avatar || likes
    ? {
        ...(bio ? { bio } : {}),
        ...(likes ? { likes } : {}),
        ...(avatar ? { avatar } : {}),
      }
    : undefined;
}
