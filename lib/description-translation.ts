import { isLocale, type Locale } from './i18n';
import { isReadingForLocale } from './reading-script';

export type TranslationKind = 'description' | 'reading';

const storageKey = 'musubi-description-translations-v2';
const maximumEntries = 60;
const maximumCacheCharacters = 120000;
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string>>();
const pendingBundles = new Map<string, Promise<string[]>>();
let restored = false;

function cacheSize() {
  let size = 0;
  for (const [key, value] of cache) size += key.length + value.length;
  return size;
}

function trimCache() {
  while (cache.size > maximumEntries || cacheSize() > maximumCacheCharacters) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function restoreCache() {
  if (restored || typeof window === 'undefined') return;
  restored = true;
  try {
    const saved = window.sessionStorage.getItem(storageKey);
    if (!saved || saved.length > maximumCacheCharacters * 4) return;
    const entries: unknown = JSON.parse(saved);
    if (!Array.isArray(entries)) return;
    for (const entry of entries.slice(-maximumEntries)) {
      if (
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        entry[0].length <= 12000 &&
        typeof entry[1] === 'string' &&
        entry[1].trim() &&
        entry[1].length <= 6000
      )
        cache.set(entry[0], entry[1]);
    }
    trimCache();
  } catch {
    // Translations remain available when session storage is blocked or full.
  }
}

function remember(key: string, text: string) {
  cache.delete(key);
  cache.set(key, text);
  trimCache();
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify([...cache]));
  } catch {
    // A successful translation does not depend on browser storage.
  }
}

/** Called only after a language choice. Shared requests must not be aborted by
 * one component; callers ignore stale results when their selection changes. */
export function translateDescription(
  text: string,
  source: Locale | undefined,
  target: Locale,
): Promise<string> {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 2000 ||
    !isLocale(target) ||
    (source !== undefined && !isLocale(source))
  )
    return Promise.reject(new Error('Invalid translation request'));
  if (source === target) return Promise.resolve(text);
  restoreCache();
  const key = JSON.stringify([source || 'auto', target, text]);
  const cached = cache.get(key);
  if (cached !== undefined) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const existing = pending.get(key);
  if (existing) return existing;
  const operation = (async () => {
    const controller = new AbortController();
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_, reject) => {
      deadline = setTimeout(() => {
        controller.abort();
        reject(new Error('Translation timed out'));
      }, 45000);
    });
    try {
      const data: unknown = await Promise.race([
        (async () => {
          const response = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, source, target }),
            credentials: 'same-origin',
            signal: controller.signal,
          });
          if (!response.ok) throw new Error('Translation unavailable');
          return response.json();
        })(),
        expired,
      ]);
      if (
        !data ||
        typeof data !== 'object' ||
        !('text' in data) ||
        typeof data.text !== 'string' ||
        !data.text.trim() ||
        data.text.length > 6000 ||
        !('language' in data) ||
        data.language !== target
      )
        throw new Error('Invalid translation response');
      remember(key, data.text);
      return data.text;
    } finally {
      clearTimeout(deadline);
    }
  })();
  pending.set(key, operation);
  void operation.finally(() => pending.delete(key)).catch(() => {});
  return operation;
}

/** Translate the visible parts of one gift together, preserving every field. */
export async function translateDescriptionBundle(
  texts: string[],
  source: Locale | undefined,
  target: Locale,
  kinds?: TranslationKind[],
): Promise<string[]> {
  if (
    !Array.isArray(texts) ||
    texts.length > 40 ||
    !texts.every(
      (text) =>
        typeof text === 'string' && !!text.trim() && text.length <= 2000,
    ) ||
    !isLocale(target) ||
    (source !== undefined && !isLocale(source)) ||
    (kinds !== undefined &&
      (!Array.isArray(kinds) ||
        kinds.length !== texts.length ||
        !kinds.every((kind) => kind === 'description' || kind === 'reading')))
  )
    throw new Error('Invalid translation request');
  type Segment = { text: string; kind: TranslationKind };
  const segments: Segment[] = texts.map((text, index) => ({
    text,
    kind: kinds?.[index] || 'description',
  }));
  if (
    texts.length === 0 ||
    (source === target &&
      segments.every(
        ({ text, kind }) =>
          kind !== 'reading' || isReadingForLocale(text, target),
      ))
  )
    return [...texts];
  restoreCache();
  const cacheKey = ({ text, kind }: Segment) =>
    JSON.stringify(
      kind === 'reading'
        ? [source || 'auto', target, kind, text]
        : [source || 'auto', target, text],
    );
  // Keep local copies because a large translation can evict older cache entries.
  const translated = new Map<string, string>();
  for (const segment of segments) {
    const key = cacheKey(segment);
    if (
      source === target &&
      (segment.kind !== 'reading' || isReadingForLocale(segment.text, target))
    ) {
      translated.set(key, segment.text);
      continue;
    }
    const cached = cache.get(key);
    if (cached === undefined) continue;
    if (segment.kind === 'reading' && !isReadingForLocale(cached, target)) {
      cache.delete(key);
      continue;
    }
    translated.set(key, cached);
  }
  const missing = [
    ...new Map(
      segments.map((segment) => [cacheKey(segment), segment]),
    ).values(),
  ].filter((segment) => !translated.has(cacheKey(segment)));
  const chunks: Segment[][] = [];
  let chunk: Segment[] = [],
    characters = 0,
    bytes = 0;
  for (const segment of missing) {
    const { text } = segment;
    const length = new TextEncoder().encode(text).length;
    if (length > 8000) throw new Error('Invalid translation request');
    if (
      chunk.length &&
      (characters + text.length > 4000 || bytes + length > 8000)
    ) {
      chunks.push(chunk);
      chunk = [];
      characters = 0;
      bytes = 0;
    }
    chunk.push(segment);
    characters += text.length;
    bytes += length;
  }
  if (chunk.length) chunks.push(chunk);
  for (const chunk of chunks) {
    const texts = chunk.map((segment) => segment.text);
    const kinds = chunk.map((segment) => segment.kind);
    const hasReading = kinds.includes('reading');
    const requestKey = JSON.stringify([source || 'auto', target, chunk]);
    let operation = pendingBundles.get(requestKey);
    if (!operation) {
      operation = (async () => {
        const controller = new AbortController();
        let deadline: ReturnType<typeof setTimeout> | undefined;
        const expired = new Promise<never>((_, reject) => {
          deadline = setTimeout(() => {
            controller.abort();
            reject(new Error('Translation timed out'));
          }, 45000);
        });
        try {
          const data: unknown = await Promise.race([
            (async () => {
              const response = await fetch('/api/translate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  texts,
                  source,
                  target,
                  ...(hasReading ? { kinds } : {}),
                }),
                credentials: 'same-origin',
                signal: controller.signal,
              });
              if (!response.ok) throw new Error('Translation unavailable');
              return response.json();
            })(),
            expired,
          ]);
          if (
            !data ||
            typeof data !== 'object' ||
            !('language' in data) ||
            data.language !== target ||
            !('texts' in data) ||
            !Array.isArray(data.texts) ||
            data.texts.length !== texts.length ||
            !data.texts.every(
              (text, index): text is string =>
                typeof text === 'string' &&
                !!text.trim() &&
                text.length <= 6000 &&
                (chunk[index].kind !== 'reading' ||
                  isReadingForLocale(text, target)),
            )
          )
            throw new Error('Invalid translation response');
          data.texts.forEach((text, index) =>
            remember(cacheKey(chunk[index]), text),
          );
          return data.texts;
        } finally {
          clearTimeout(deadline);
        }
      })();
      pendingBundles.set(requestKey, operation);
      void operation
        .finally(() => pendingBundles.delete(requestKey))
        .catch(() => {});
    }
    const values = await operation;
    chunk.forEach((segment, index) =>
      translated.set(cacheKey(segment), values[index]),
    );
  }
  return segments.map((segment) => {
    const value = translated.get(cacheKey(segment));
    if (value === undefined) throw new Error('Translation unavailable');
    return value;
  });
}
