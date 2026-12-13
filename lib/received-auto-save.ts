import { normalizeSpokenLanguage } from './spoken-language';
import { collectionFetch, collectionKey, idPattern } from './keepsakes';
import { prepareRecipientProfile } from './recipient-profile-preflight';

type ReceiptProfile = {
  profile?: unknown;
  profileSeeded?: boolean;
  recipientSpokenLanguage?: string;
};
export type AutoReceiveResult =
  | ({ id: string; newlyReceived?: true } & ReceiptProfile)
  | ({ ownGift: true; source: string } & ReceiptProfile);

const QUEUE_KEY = 'musubi-pending-received-v1';
const MAX_PENDING = 50;
const REQUEST_TIMEOUT_MS = 10_000;
type PendingState = {
  owner: string;
  ids: Set<string>;
  settled: Set<string>;
};
let state: PendingState | undefined;
const inFlight = new Map<string, Promise<AutoReceiveResult>>();

function validId(id: unknown): id is string {
  return typeof id === 'string' && idPattern.test(id);
}

function rememberSettled(current: PendingState, id: string) {
  current.settled.delete(id);
  current.settled.add(id);
  if (current.settled.size > MAX_PENDING * 4)
    current.settled.delete(current.settled.values().next().value!);
}

function persist(current: PendingState) {
  try {
    localStorage.setItem(
      QUEUE_KEY,
      JSON.stringify({ owner: current.owner, ids: [...current.ids] }),
    );
  } catch {
    // The bounded queue still works for this page session without browser storage.
  }
}

function pendingFor(owner: string): PendingState {
  if (!state || state.owner !== owner)
    state = { owner, ids: new Set(), settled: new Set() };
  const current = state;
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || 'null');
    if (raw && raw.owner === owner && Array.isArray(raw.ids)) {
      for (const id of raw.ids.slice(-MAX_PENDING))
        if (validId(id) && !current.settled.has(id)) current.ids.add(id);
    } else if (raw) {
      // A restored collection key must never inherit another person's pending gifts.
      persist(current);
    }
  } catch {
    // An unreadable store leaves the session's pending gifts intact.
  }
  while (current.ids.size > MAX_PENDING) {
    const oldest = current.ids.values().next().value!;
    current.ids.delete(oldest);
    rememberSettled(current, oldest);
  }
  return current;
}

function enqueue(owner: string, id: string) {
  const current = pendingFor(owner);
  current.settled.delete(id);
  current.ids.delete(id);
  current.ids.add(id);
  while (current.ids.size > MAX_PENDING) {
    const oldest = current.ids.values().next().value!;
    current.ids.delete(oldest);
    rememberSettled(current, oldest);
  }
  persist(current);
}

function finish(owner: string, id: string) {
  if (collectionKey() !== owner) return;
  const current = pendingFor(owner);
  current.ids.delete(id);
  rememberSettled(current, id);
  persist(current);
}

/** Queue before starting a request so an interrupted navigation can be retried. */
export function queueAutoReceive(id: string): void {
  if (!validId(id)) return;
  enqueue(collectionKey(), id);
}

async function postReceived(
  id: string,
  owner: string,
): Promise<AutoReceiveResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<AutoReceiveResult>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error('cloudError'));
    }, REQUEST_TIMEOUT_MS);
  });
  const request = (async (): Promise<AutoReceiveResult> => {
    const preparation = prepareRecipientProfile();
    if (preparation) await preparation;
    if (controller.signal.aborted) throw new Error('cloudError');
    if (collectionKey() !== owner) throw new Error('collectionChanged');
    const response = await collectionFetch('/api/received', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ giftId: id }),
      keepalive: true,
      signal: controller.signal,
    });
    if (collectionKey() !== owner) throw new Error('collectionChanged');
    if (response.status === 404) {
      finish(owner, id);
      throw new Error('notFound');
    }
    if (response.status === 409) {
      const detail = (await response.json().catch(() => ({}))) as {
        code?: unknown;
      };
      if (collectionKey() !== owner) throw new Error('collectionChanged');
      if (detail.code === 'giftAlreadyReceived') {
        finish(owner, id);
        throw new Error('giftAlreadyReceived');
      }
    }
    if (!response.ok)
      throw new Error(response.status === 429 ? 'uploadLimit' : 'cloudError');
    const data: unknown = await response.json();
    if (collectionKey() !== owner) throw new Error('collectionChanged');
    if (controller.signal.aborted) throw new Error('cloudError');
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error('cloudError');
    const saved = data as Record<string, unknown>;
    const spokenLanguage = normalizeSpokenLanguage(
      saved.recipientSpokenLanguage,
    );
    const profile = Object.hasOwn(saved, 'profile')
      ? {
          profile: saved.profile,
          profileSeeded: saved.profileSeeded === true,
          ...(spokenLanguage
            ? { recipientSpokenLanguage: spokenLanguage }
            : {}),
        }
      : {};
    if (saved.ownGift === true && saved.source === id)
      return { ownGift: true, source: id, ...profile };
    if (!('ownGift' in saved) && validId(saved.id))
      return {
        id: saved.id,
        ...profile,
        ...(response.status === 201 ? { newlyReceived: true as const } : {}),
      };
    throw new Error('cloudError');
  })();
  try {
    // Keep the deadline active through response-body reading and validation.
    return await Promise.race([request, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function autoReceiveGift(id: string): Promise<AutoReceiveResult> {
  if (!validId(id)) return Promise.reject(new Error('invalidGift'));
  const owner = collectionKey();
  const key = owner + ':' + id;
  const running = inFlight.get(key);
  if (running) return running;
  enqueue(owner, id);
  const pending = (async (): Promise<AutoReceiveResult> => {
    const result = await postReceived(id, owner);
    if (collectionKey() !== owner) throw new Error('collectionChanged');
    finish(owner, id);
    return result;
  })().finally(() => {
    if (inFlight.get(key) === pending) inFlight.delete(key);
  });
  inFlight.set(key, pending);
  return pending;
}

/** Best effort: failures stay queued and never prevent opening the collection. */
export async function flushPendingReceived(): Promise<void> {
  const owner = collectionKey();
  const ids = [...pendingFor(owner).ids];
  await Promise.allSettled(
    ids.map((id) =>
      collectionKey() === owner
        ? autoReceiveGift(id)
        : Promise.reject(new Error('collectionChanged')),
    ),
  );
}
