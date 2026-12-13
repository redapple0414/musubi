type LinkRequestIdentity = {
  owner: string;
  metadata: string;
  image: Blob | null;
  audio: Blob | null;
  giftIdentity?: string;
};

const mediaIds = new WeakMap<Blob, number>();
type LinkRequest = {
  promise: Promise<unknown>;
  retainUntilDelivered: boolean;
  completedAt?: number;
};
const pending = new Map<string, LinkRequest>();
const retainedLimit = 24;
const retentionMs = 30 * 60 * 1000;
let nextMediaId = 0;

function mediaId(blob: Blob | null) {
  if (!blob) return 0;
  let id = mediaIds.get(blob);
  if (!id) {
    id = ++nextMediaId;
    mediaIds.set(blob, id);
  }
  return id;
}

function makeRoomForRetainedRequest() {
  const retained: [string, LinkRequest][] = [];
  for (const [key, item] of pending) {
    if (!item.retainUntilDelivered) continue;
    if (
      item.completedAt !== undefined &&
      Date.now() - item.completedAt >= retentionMs
    )
      pending.delete(key);
    else retained.push([key, item]);
  }
  if (retained.length < retainedLimit) return true;
  const completed = retained
    .filter(([, item]) => item.completedAt !== undefined)
    .sort((a, b) => a[1].completedAt! - b[1].completedAt!)[0];
  if (!completed) return false;
  pending.delete(completed[0]);
  return true;
}

/** Remounts share an upload. Closed dialogs can pick up its result on reopening. */
export function giftLinkRequest<T>(
  identity: LinkRequestIdentity,
  create: () => Promise<T>,
  options: { retainUntilDelivered?: boolean } = {},
): Promise<T> {
  const key = JSON.stringify([
    identity.owner,
    identity.metadata,
    identity.giftIdentity
      ? ['saved', identity.giftIdentity]
      : [mediaId(identity.image), mediaId(identity.audio)],
  ]);
  const existing = pending.get(key);
  if (existing) {
    if (
      existing.completedAt !== undefined &&
      Date.now() - existing.completedAt >= retentionMs
    )
      pending.delete(key);
    else return existing.promise as Promise<T>;
  }
  if (options.retainUntilDelivered && !makeRoomForRetainedRequest())
    return Promise.reject(new Error('cloudError'));
  const request = Promise.resolve().then(create);
  const item: LinkRequest = {
    promise: request,
    retainUntilDelivered: !!options.retainUntilDelivered,
  };
  pending.set(key, item);
  const clear = () => {
    if (pending.get(key) === item) pending.delete(key);
  };
  void request.then(() => {
    if (item.retainUntilDelivered) item.completedAt = Date.now();
    else clear();
  }, clear);
  return request;
}

/** Once the saved gift remembers its link, a later intentional re-share is fresh. */
export function acknowledgeGiftLinkRequest(request: Promise<unknown>) {
  for (const [key, item] of pending) {
    if (item.promise === request) {
      pending.delete(key);
      return;
    }
  }
}

/** Stop waiting in the UI without aborting an upload the server may have accepted. */
export function observeGiftLinkRequest<T>(
  request: Promise<T>,
  handlers: {
    onSuccess: (result: T) => void;
    onFailure: (reason: unknown) => void;
    onWaitTimeout: () => void;
  },
  timeoutMs = 30_000,
) {
  let active = true;
  const timer = setTimeout(() => {
    if (active) handlers.onWaitTimeout();
  }, timeoutMs);
  void request.then(
    (result) => {
      clearTimeout(timer);
      if (active) handlers.onSuccess(result);
    },
    (reason: unknown) => {
      clearTimeout(timer);
      if (active) handlers.onFailure(reason);
    },
  );
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
