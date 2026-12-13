/* oxlint-disable typescript/no-require-imports -- Browser persistence contracts with mocked storage and network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');

const KEY = 'musubi-collection-key';
const QUEUE = 'musubi-pending-received-v1';
const alice = 'a'.repeat(64);
const bob = 'b'.repeat(64);
const sourceId = '1'.repeat(32);
const otherId = '2'.repeat(32);
const receivedId = '3'.repeat(32);

function compile(file, imports = {}) {
  const source = new Module(file);
  source.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error('Unexpected import: ' + name);
  };
  source._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return source.exports;
}

function harness(t, options = {}) {
  const originalStorage = global.localStorage;
  const originalFetch = global.fetch;
  const values = new Map([[KEY, alice]]);
  const storage = {
    getItem(key) {
      if (options.blocked) throw new Error('Browser storage is blocked');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (options.blocked) throw new Error('Browser storage is blocked');
      values.set(key, String(value));
    },
  };
  global.localStorage = storage;
  const keepsakes = compile('lib/keepsakes.ts');
  const load = () =>
    compile('lib/received-auto-save.ts', {
      './keepsakes': keepsakes,
      './spoken-language': compile('lib/spoken-language.ts'),
      './recipient-profile-preflight': {
        prepareRecipientProfile: () => options.prepareProfile?.(),
      },
    });
  t.after(() => {
    if (originalStorage === undefined) delete global.localStorage;
    else global.localStorage = originalStorage;
    global.fetch = originalFetch;
  });
  return {
    api: load(),
    keepsakes,
    load,
    values,
    storage,
    options,
    pending: () => JSON.parse(values.get(QUEUE) || '{"ids":[]}').ids,
  };
}

void test('an interrupted save remains queued across page reload and flush uses authenticated keepalive requests', async (t) => {
  const h = harness(t);
  let calls = 0;
  global.fetch = async (url, init) => {
    calls++;
    assert.equal(url, '/api/received');
    assert.equal(init.method, 'POST');
    assert.equal(init.keepalive, true);
    assert.equal(
      new Headers(init.headers).get('Authorization'),
      'Bearer ' + alice,
    );
    assert.deepEqual(JSON.parse(init.body), { giftId: sourceId });
    if (calls === 1) throw new Error('Network disconnected');
    return Response.json({ id: receivedId });
  };
  await assert.rejects(h.api.autoReceiveGift(sourceId), /Network disconnected/);
  assert.deepEqual(h.pending(), [sourceId]);
  const nextPage = h.load();
  await nextPage.flushPendingReceived();
  assert.equal(calls, 2);
  assert.deepEqual(h.pending(), []);
});
void test('a gift claimed by another person leaves the durable retry queue with its specific error', async (t) => {
  const h = harness(t);
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({ code: 'giftAlreadyReceived' }, { status: 409 });
  };
  await assert.rejects(h.api.autoReceiveGift(sourceId), /giftAlreadyReceived/);
  assert.deepEqual(h.pending(), []);
  await h.api.flushPendingReceived();
  assert.equal(calls, 1);
});

void test('your own shared gift is acknowledged without adding a received id or retrying it', async (t) => {
  const h = harness(t);
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({ ownGift: true, source: sourceId });
  };
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    ownGift: true,
    source: sourceId,
  });
  assert.deepEqual(h.pending(), []);
  await h.api.flushPendingReceived();
  assert.equal(calls, 1);
});

void test('parallel saves of the same gift share one request and one validated result', async (t) => {
  const h = harness(t);
  let resolve;
  let calls = 0;
  global.fetch = () => {
    calls++;
    return new Promise((done) => {
      resolve = done;
    });
  };
  const first = h.api.autoReceiveGift(sourceId);
  const second = h.api.autoReceiveGift(sourceId);
  assert.equal(first, second);
  assert.equal(calls, 1);
  resolve(Response.json({ id: receivedId }));
  assert.deepEqual(await first, { id: receivedId });
  assert.deepEqual(await second, { id: receivedId });
  assert.deepEqual(h.pending(), []);
});

void test('invalid ids never enter storage or reach the network', async (t) => {
  const h = harness(t);
  global.fetch = async () => {
    throw new Error('Invalid ids must not be sent');
  };
  for (const id of [
    '',
    'wrong',
    'a'.repeat(31),
    '../gift/' + sourceId,
    sourceId.toUpperCase().replace('1', 'A'),
  ]) {
    h.api.queueAutoReceive(id);
    await assert.rejects(h.api.autoReceiveGift(id), /invalidGift/);
  }
  assert.deepEqual(h.pending(), []);
  await h.api.flushPendingReceived();
});

void test('unavailable links leave the queue while transient errors and invalid successful responses remain retryable', async (t) => {
  const h = harness(t);
  global.fetch = async () => new Response('', { status: 404 });
  await assert.rejects(h.api.autoReceiveGift(sourceId), /notFound/);
  assert.deepEqual(h.pending(), []);
  for (const response of [
    new Response('', { status: 429 }),
    new Response('', { status: 503 }),
    Response.json({ id: 'wrong' }),
    Response.json({ ownGift: true, source: otherId }),
  ]) {
    global.fetch = async () => response;
    await assert.rejects(h.api.autoReceiveGift(sourceId));
    assert.deepEqual(h.pending(), [sourceId]);
  }
  global.fetch = async () => Response.json({ id: receivedId });
  await h.api.flushPendingReceived();
  assert.deepEqual(h.pending(), []);
});

void test('blocked browser storage retains a bounded session queue and one stable collection identity', async (t) => {
  const h = harness(t, { blocked: true });
  const identities = [];
  let online = false;
  global.fetch = async (_url, init) => {
    identities.push(new Headers(init.headers).get('Authorization'));
    if (!online) throw new Error('Offline');
    return Response.json({ id: receivedId });
  };
  await assert.rejects(h.api.autoReceiveGift(sourceId), /Offline/);
  online = true;
  await h.api.flushPendingReceived();
  assert.equal(identities.length, 2);
  assert.match(identities[0], /^Bearer [a-f0-9]{64}$/);
  assert.equal(identities[0], identities[1]);
  await h.api.flushPendingReceived();
  assert.equal(
    identities.length,
    2,
    'successful fallback saves are removed from memory',
  );
  h.options.blocked = false;
  assert.equal(
    h.keepsakes.collectionKey(),
    alice,
    'a real saved identity wins when storage becomes available',
  );
});

void test('collection-key changes cannot send the old owner queue to the new owner', async (t) => {
  const h = harness(t);
  const sent = [];
  global.fetch = async (_url, init) => {
    sent.push([
      new Headers(init.headers).get('Authorization'),
      JSON.parse(init.body).giftId,
    ]);
    throw new Error('Offline');
  };
  await assert.rejects(h.api.autoReceiveGift(sourceId));
  h.storage.setItem(KEY, bob);
  global.fetch = async (_url, init) => {
    sent.push([
      new Headers(init.headers).get('Authorization'),
      JSON.parse(init.body).giftId,
    ]);
    return Response.json({ id: receivedId });
  };
  await h.api.flushPendingReceived();
  assert.equal(sent.length, 1);
  h.api.queueAutoReceive(otherId);
  await h.api.flushPendingReceived();
  assert.deepEqual(sent, [
    ['Bearer ' + alice, sourceId],
    ['Bearer ' + bob, otherId],
  ]);
});

void test('an in-flight response for a prior owner cannot clear or impersonate the new owner request', async (t) => {
  const h = harness(t);
  const requests = [];
  global.fetch = (_url, init) =>
    new Promise((resolve) => {
      requests.push({
        owner: new Headers(init.headers).get('Authorization'),
        resolve,
      });
    });
  const first = h.api.autoReceiveGift(sourceId);
  const rejected = assert.rejects(
    first,
    /collectionChanged|Collection changed/,
  );
  h.storage.setItem(KEY, bob);
  const second = h.api.autoReceiveGift(sourceId);
  assert.equal(requests.length, 2);
  assert.notEqual(first, second);
  requests[0].resolve(Response.json({ id: receivedId }));
  await rejected;
  assert.deepEqual(h.pending(), [sourceId]);
  requests[1].resolve(Response.json({ id: otherId }));
  assert.deepEqual(await second, { id: otherId });
  assert.deepEqual(h.pending(), []);
});

void test('the pending queue is bounded and flush completes even when some requests fail', async (t) => {
  const h = harness(t);
  const ids = Array.from({ length: 60 }, (_, index) =>
    index.toString(16).padStart(32, '0'),
  );
  for (const id of ids) h.api.queueAutoReceive(id);
  assert.deepEqual(h.pending(), ids.slice(-50));
  let calls = 0;
  global.fetch = async (_url, init) => {
    calls++;
    const id = JSON.parse(init.body).giftId;
    if (id === ids[59]) throw new Error('Temporary failure');
    return Response.json({ id: receivedId });
  };
  await h.api.flushPendingReceived();
  assert.equal(calls, 50);
  assert.deepEqual(h.pending(), [ids[59]]);
});

void test('a stalled request times out without blocking collection loading forever and remains queued', async (t) => {
  const h = harness(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  global.fetch = (_url, init) => {
    signal = init.signal;
    return new Promise(() => {});
  };
  h.api.queueAutoReceive(sourceId);
  const flush = h.api.flushPendingReceived();
  t.mock.timers.tick(10_000);
  await flush;
  assert.equal(signal.aborted, true);
  assert.deepEqual(h.pending(), [sourceId]);
});

void test('the deadline also covers a stalled response body and releases the in-flight request for retry', async (t) => {
  const h = harness(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal;
  let readingBody = false;
  global.fetch = async (_url, init) => {
    signal = init.signal;
    const response = Response.json({ id: receivedId });
    response.json = () => {
      readingBody = true;
      return new Promise(() => {});
    };
    return response;
  };
  h.api.queueAutoReceive(sourceId);
  const flush = h.api.flushPendingReceived();
  for (let tick = 0; tick < 5; tick++) await Promise.resolve();
  assert.equal(readingBody, true, 'headers arrived and JSON reading started');
  t.mock.timers.tick(10_000);
  await flush;
  assert.equal(signal.aborted, true);
  assert.deepEqual(h.pending(), [sourceId]);
  global.fetch = async () => Response.json({ id: receivedId });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), { id: receivedId });
  assert.deepEqual(h.pending(), []);
});

void test('receipt profile metadata survives new and idempotent responses without changing legacy receipts', async (t) => {
  const h = harness(t);
  const profile = { name: 'María', homeCountry: 'MX', bio: 'Hello' };
  global.fetch = async () =>
    Response.json({ id: receivedId, profile, profileSeeded: true });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    id: receivedId,
    profile,
    profileSeeded: true,
  });
  global.fetch = async () =>
    Response.json({ id: receivedId, profile, profileSeeded: false });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    id: receivedId,
    profile,
    profileSeeded: false,
  });
  global.fetch = async () =>
    Response.json({
      ownGift: true,
      source: sourceId,
      profile: null,
      profileSeeded: false,
    });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    ownGift: true,
    source: sourceId,
    profile: null,
    profileSeeded: false,
  });
});

void test('legacy registration blocks the POST until profile completion, keeping the gift queued', async (t) => {
  const error = new Error('profileRegistrationRequired');
  const h = harness(t, { prepareProfile: () => Promise.reject(error) });
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({ id: receivedId });
  };
  await assert.rejects(
    h.api.autoReceiveGift(sourceId),
    /profileRegistrationRequired/,
  );
  assert.equal(calls, 0);
  assert.deepEqual(h.pending(), [sourceId]);
  h.options.prepareProfile = () => undefined;
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), { id: receivedId });
  assert.equal(calls, 1);
});

void test('a stalled identity preflight cannot send a late gift POST after the receipt deadline', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish;
  const h = harness(t, {
    prepareProfile: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({ id: receivedId });
  };
  const request = h.api.autoReceiveGift(sourceId);
  const rejected = assert.rejects(request, /cloudError/);
  t.mock.timers.tick(10000);
  await rejected;
  finish();
  await Promise.resolve();
  assert.equal(calls, 0);
  assert.deepEqual(h.pending(), [sourceId]);
  h.options.prepareProfile = () => undefined;
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), { id: receivedId });
  assert.equal(calls, 1);
});

void test('the proven first-receipt language survives retries while malformed hints are ignored', async (t) => {
  const h = harness(t);
  for (const seeded of [true, false]) {
    global.fetch = async () =>
      Response.json({
        id: receivedId,
        profile: { name: 'A' },
        profileSeeded: seeded,
        recipientSpokenLanguage: 'ja-JP',
      });
    assert.equal(
      (await h.api.autoReceiveGift(sourceId)).recipientSpokenLanguage,
      'ja-JP',
    );
  }
  global.fetch = async () =>
    Response.json({
      id: receivedId,
      profile: { name: 'A' },
      recipientSpokenLanguage: 'invalid',
    });
  assert.equal(
    (await h.api.autoReceiveGift(sourceId)).recipientSpokenLanguage,
    undefined,
  );
});

void test('only an HTTP201 newly persisted receipt signals the one-shot receiving celebration', async (t) => {
  const h = harness(t);
  global.fetch = async () => Response.json({ id: receivedId }, { status: 201 });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    id: receivedId,
    newlyReceived: true,
  });
  global.fetch = async () => Response.json({ id: receivedId }, { status: 200 });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), { id: receivedId });
  global.fetch = async () =>
    Response.json({ ownGift: true, source: sourceId }, { status: 201 });
  assert.deepEqual(await h.api.autoReceiveGift(sourceId), {
    ownGift: true,
    source: sourceId,
  });
});
