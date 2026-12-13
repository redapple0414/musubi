import type { DarumaProgress } from './daruma';
import type { Country, Design, Input } from './gifts';
import type { GiftType } from './gift-types';
import type { SocialLink } from './social-links';
import type { SenderProfile } from './sender-profile';
export type Encounter = {
  linked?: boolean;
  bio?: string;
  wish?: string;
  avatar?: string;
  id: string;
  name: string;
  country: string;
  place: string;
  likes: string;
  notes?: string;
  photo: boolean;
  created: number;
};
export type PublicGift = {
  daruma?: DarumaProgress;
  giftType?: GiftType;
  id: string;
  country: Country;
  name: string;
  giver: string;
  giverProfile?: SenderProfile;
  giverSocials?: SocialLink[];
  language: Input['language'];
  spokenLanguage?: string;
  /** Private first-receipt preference; never a profile language field. */
  recipientSpokenLanguage?: string;
  design: Omit<Design, 'artPrompt' | 'darumaPortrait'>;
  format?: 'kaavad-v1';
  image: boolean;
  audio: boolean;
  created: number;
};
export type OwnedGift = PublicGift & { encounter?: string };
export const tokenPattern = /^[a-f0-9]{64}$/;
export const idPattern = /^[a-f0-9]{32}$/;
export function randomToken(bytes = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}
let sessionCollectionKey: string | undefined;
let accountCollectionScope: string | undefined;
let connectedCollection = false;
/** Original browser capability. Never replace it with a public account cache tag. */
export function browserCollectionKey() {
  try {
    const old = localStorage.getItem('musubi-collection-key');
    if (old && tokenPattern.test(old)) {
      sessionCollectionKey = old;
      return old;
    }
    const next = sessionCollectionKey || randomToken();
    sessionCollectionKey = next;
    localStorage.setItem('musubi-collection-key', next);
    return next;
  } catch {
    // A blocked or full browser store must not change identity on every request.
    sessionCollectionKey ||= randomToken();
    return sessionCollectionKey;
  }
}
export function collectionKey() {
  return accountCollectionScope || browserCollectionKey();
}
export function configureCollectionScope(scope: string, connected: boolean) {
  if (!tokenPattern.test(scope)) throw new Error('Invalid collection scope');
  accountCollectionScope = scope;
  connectedCollection = connected;
}
export function isAccountCollection() {
  return connectedCollection;
}
export async function collectionFetch(path: string, init: RequestInit = {}) {
  const identity = collectionKey();
  const headers = new Headers(init.headers);
  headers.set('Authorization', 'Bearer ' + browserCollectionKey());
  headers.set('X-Musubi-Account-Scope', identity);
  const response = await fetch(path, {
    ...init,
    headers,
    credentials: 'same-origin',
  });
  if (collectionKey() !== identity) throw new Error('Collection changed');
  return response;
}
export async function checked(response: Response) {
  if (!response.ok)
    throw new Error(response.status === 429 ? 'uploadLimit' : 'cloudError');
  return response;
}
export function blobData(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () =>
      typeof r.result === 'string'
        ? resolve(r.result)
        : reject(new Error('photoError'));
    r.onerror = () => reject(new Error('photoError'));
    r.readAsDataURL(blob);
  });
}
// Re-encoding removes camera metadata and bounds both upload size and memory use downstream.
export async function preparePhoto(file: File): Promise<Blob> {
  if (
    file.size > 15 * 1024 * 1024 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw new Error('photoError');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('photoError');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('photoError'))),
        'image/jpeg',
        0.82,
      ),
    );
    if (blob.size > 600000) throw new Error('photoError');
    return blob;
  } finally {
    bitmap.close();
  }
}
export async function photoColors(blob: Blob): Promise<string[]> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('photoError');
    ctx.drawImage(bitmap, 0, 0, 32, 32);
    const { data } = ctx.getImageData(0, 0, 32, 32);
    const buckets = new Map<
      string,
      { n: number; r: number; g: number; b: number }
    >();
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      const key = [r, g, b].map((v) => Math.floor(v / 48)).join(',');
      const item = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      item.n++;
      item.r += r;
      item.g += g;
      item.b += b;
      buckets.set(key, item);
    }
    return [...buckets.values()]
      .sort((a, b) => b.n - a.n)
      .slice(0, 3)
      .map(
        (v) =>
          '#' +
          [v.r, v.g, v.b]
            .map((c) =>
              Math.round(c / v.n)
                .toString(16)
                .padStart(2, '0'),
            )
            .join(''),
      );
  } finally {
    bitmap.close();
  }
}
