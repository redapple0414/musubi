/* oxlint-disable typescript/no-require-imports -- Browser removal contract with mocked storage and network. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');

const owner = 'a'.repeat(64);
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

function harness(t) {
  const originalStorage = global.localStorage;
  const originalFetch = global.fetch;
  let currentOwner = owner;
  global.localStorage = {
    getItem: () => currentOwner,
    setItem: () => {},
  };
  t.after(() => {
    if (originalStorage === undefined) delete global.localStorage;
    else global.localStorage = originalStorage;
    global.fetch = originalFetch;
  });
  const keepsakes = compile('lib/keepsakes.ts');
  return {
    ...compile('lib/received-gift-removal.ts', { './keepsakes': keepsakes }),
    setOwner: (next) => {
      currentOwner = next;
    },
  };
}

void test('removal targets only the authenticated private received copy, never the shared gift or auto-add endpoint', async (t) => {
  const h = harness(t);
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push([url, init.method]);
    assert.equal(
      new Headers(init.headers).get('Authorization'),
      'Bearer ' + owner,
    );
    assert.equal(init.body, undefined);
    return Response.json({ ok: true });
  };
  await h.removeReceivedGift(receivedId);
  assert.deepEqual(calls, [['/api/received/' + receivedId, 'DELETE']]);
});

void test('a retry succeeds when another tab or an interrupted response already removed the entry', async (t) => {
  const h = harness(t);
  global.fetch = async () => new Response('', { status: 404 });
  await h.removeReceivedGift(receivedId);
});

void test('network or server errors remain failures so the detail can stay open for retry', async (t) => {
  const h = harness(t);
  global.fetch = async () => {
    throw new Error('Offline');
  };
  await assert.rejects(h.removeReceivedGift(receivedId), /Offline/);
  for (const status of [401, 403, 429, 503]) {
    global.fetch = async () => new Response('', { status });
    await assert.rejects(h.removeReceivedGift(receivedId));
  }
  global.fetch = async () => Response.json({ ok: true });
  await h.removeReceivedGift(receivedId);
});

void test('invalid gift ids cannot reach any removal endpoint', async (t) => {
  const h = harness(t);
  global.fetch = async () => {
    throw new Error('No request should be made');
  };
  for (const id of ['', '../gifts/' + receivedId, 'abc', 'F'.repeat(32)])
    await assert.rejects(h.removeReceivedGift(id), /invalidGift/);
});

void test('changing the collection identity while removing does not report success for the new collection', async (t) => {
  const h = harness(t);
  let resolve;
  global.fetch = () =>
    new Promise((done) => {
      resolve = done;
    });
  const pending = h.removeReceivedGift(receivedId);
  h.setOwner('b'.repeat(64));
  resolve(Response.json({ ok: true }));
  await assert.rejects(pending, /collectionChanged|Collection changed/);
});

void test('a stalled removal stops waiting and can be retried without creating a received copy', async (t) => {
  const h = harness(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  global.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () =>
        reject(new Error('Timed out')),
      );
    });
  const failure = assert.rejects(h.removeReceivedGift(receivedId), /Timed out/);
  t.mock.timers.tick(10_000);
  await failure;
  global.fetch = async (url, init) => {
    assert.equal(url, '/api/received/' + receivedId);
    assert.equal(init.method, 'DELETE');
    return new Response('', { status: 404 });
  };
  await h.removeReceivedGift(receivedId);
});
