/* oxlint-disable typescript/no-require-imports -- Browser identity/cache race tests with isolated real TypeScript helpers. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');

const alice = 'a'.repeat(64),
  bob = 'b'.repeat(64);
const profileFile = fs.readFileSync('lib/profile-client.ts', 'utf8');
const profileKey = profileFile.includes("'musubi-kanji-profile'")
  ? 'musubi-kanji-profile'
  : 'musubi-profile';
const ownerKey = profileKey.replace(/profile$/, 'collection-key');
const countries = new Set(['japan', 'scotland', 'india', 'mexico', 'trinidad']);

function harness(t, blocked = false) {
  const savedGlobals = new Map(
    ['localStorage', 'fetch', 'window'].map((key) => [key, global[key]]),
  );
  const values = new Map([[ownerKey, alice]]);
  const events = [];
  global.localStorage = {
    getItem(key) {
      if (blocked) throw new Error('Storage unavailable');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (blocked) throw new Error('Storage unavailable');
      values.set(key, String(value));
    },
    removeItem(key) {
      if (blocked) throw new Error('Storage unavailable');
      values.delete(key);
    },
  };
  global.window = new EventTarget();
  global.window.addEventListener('musubi-profile-updated', (event) =>
    events.push(event.detail),
  );
  t.after(() => {
    for (const [key, value] of savedGlobals) {
      if (value === undefined) delete global[key];
      else global[key] = value;
    }
  });
  const modules = new Map();
  function load(filename) {
    const file = path.resolve(filename);
    if (modules.has(file)) return modules.get(file);
    if (file.endsWith('.json'))
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    if (file.endsWith('/gifts.ts'))
      return {
        isCountry: (value) => countries.has(value),
        gifts: [...countries].map((id) => ({ id })),
      };
    if (file.endsWith('/i18n.ts'))
      return {
        isLocale: (value) => ['en', 'ja', 'es', 'pt', 'hi'].includes(value),
      };
    const compiled = new Module(file);
    modules.set(file, compiled.exports);
    compiled.require = (name) => {
      if (!name.startsWith('.')) return require(name);
      let target = path.resolve(path.dirname(file), name);
      if (!path.extname(target)) target += '.ts';
      return load(target);
    };
    compiled._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
    modules.set(file, compiled.exports);
    return compiled.exports;
  }
  const api = load('lib/profile-client.ts');
  global.fetch = async () => {
    throw new Error('Unexpected external request');
  };
  return {
    api,
    values,
    events,
    setOwner: (owner) => values.set(ownerKey, owner),
    currentCache: () => JSON.parse(values.get(profileKey) || 'null'),
  };
}

const own = (name = 'Akari') => ({
  name,
  homeCountry: 'JP',
  bio: 'Hello',
  socials: [],
});
function delayed() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

void test('remote profile reads use the collection identity and do not silently write or publish a profile', async (t) => {
  const h = harness(t);
  global.fetch = async (url, init) => {
    assert.equal(url, '/api/profile');
    assert.equal(
      new Headers(init.headers).get('Authorization'),
      'Bearer ' + alice,
    );
    assert.equal(init.method, undefined);
    return Response.json({ profile: own() });
  };
  assert.equal((await h.api.readRemoteProfile()).name, 'Akari');
  assert.equal(h.currentCache(), null);
  assert.deepEqual(h.events, []);
});

void test('saving a self-profile authenticates the request, preserves separate gift culture, and publishes only the canonical response', async (t) => {
  const h = harness(t);
  h.values.set(
    profileKey,
    JSON.stringify({ ...own('Old name'), country: 'scotland' }),
  );
  global.fetch = async (url, init) => {
    assert.equal(url, '/api/profile');
    assert.equal(init.method, 'PUT');
    assert.equal(
      new Headers(init.headers).get('Authorization'),
      'Bearer ' + alice,
    );
    assert.equal(JSON.parse(init.body).name, 'New name');
    return Response.json({ profile: own('Canonical name') });
  };
  const saved = await h.api.saveRemoteProfile(own('New name'));
  assert.equal(saved.name, 'Canonical name');
  assert.equal(h.currentCache().name, 'Canonical name');
  assert.equal(h.api.cachedProfile().country, 'scotland');
  assert.deepEqual(h.events, [saved]);
});

void test('a conditional legacy migration cannot request overwrite of a concurrently created canonical profile', async (t) => {
  const h = harness(t);
  global.fetch = async (_url, init) => {
    assert.equal(new Headers(init.headers).get('If-None-Match'), '*');
    return Response.json({ profile: own('Already registered') });
  };
  assert.equal(
    (await h.api.saveRemoteProfile(own('Legacy name'), { onlyIfMissing: true }))
      .name,
    'Already registered',
  );
  assert.equal(h.currentCache().name, 'Already registered');
});

void test('a profile read resolving after the collection changes is rejected before it can be used by a new owner', async (t) => {
  const h = harness(t),
    response = delayed();
  global.fetch = () => response.promise;
  const rejected = assert.rejects(
    h.api.readRemoteProfile(),
    /collection changed/i,
  );
  h.setOwner(bob);
  response.resolve(Response.json({ profile: own('Alice') }));
  await rejected;
  assert.equal(h.currentCache(), null);
  assert.deepEqual(h.events, []);
});

void test('identity checks cover response-body reading as well as response headers', async (t) => {
  const h = harness(t),
    body = delayed();
  const response = Response.json({ profile: null });
  response.json = () => body.promise;
  global.fetch = async () => response;
  const rejected = assert.rejects(
    h.api.readRemoteProfile(),
    /collection changed/i,
  );
  await Promise.resolve();
  await Promise.resolve();
  h.setOwner(bob);
  body.resolve({ profile: own('Alice') });
  await rejected;
  assert.equal(h.currentCache(), null);
});

void test('a stale profile save cannot overwrite the new owner cache or dispatch their profile event', async (t) => {
  const h = harness(t),
    response = delayed();
  global.fetch = () => response.promise;
  const rejected = assert.rejects(
    h.api.saveRemoteProfile(own('Alice')),
    /collection changed/i,
  );
  h.setOwner(bob);
  response.resolve(Response.json({ profile: own('Alice') }));
  await rejected;
  assert.equal(h.currentCache(), null);
  assert.deepEqual(h.events, []);
});

void test('out-of-order saves from two collection identities keep only the current owner result', async (t) => {
  const h = harness(t),
    requests = [];
  global.fetch = (_url, init) => {
    const response = delayed();
    requests.push({
      response,
      token: new Headers(init.headers).get('Authorization'),
    });
    return response.promise;
  };
  const first = assert.rejects(
    h.api.saveRemoteProfile(own('Alice')),
    /collection changed/i,
  );
  h.setOwner(bob);
  const second = h.api.saveRemoteProfile(own('Bob'));
  assert.deepEqual(
    requests.map((item) => item.token),
    ['Bearer ' + alice, 'Bearer ' + bob],
  );
  requests[1].response.resolve(Response.json({ profile: own('Bob') }));
  await second;
  requests[0].response.resolve(Response.json({ profile: own('Alice') }));
  await first;
  assert.equal(h.currentCache().name, 'Bob');
  assert.deepEqual(
    h.events.map((event) => event.name),
    ['Bob'],
  );
});

void test('a canonical profile cache cannot be mistaken for another collection owner legacy profile', (t) => {
  const h = harness(t);
  h.api.cacheProfile(own('Alice'));
  assert.equal(h.api.cachedProfile().name, 'Alice');
  h.setOwner(bob);
  assert.equal(h.api.cachedProfile(), null);
});

void test('genuine legacy cache is still read without converting the gift culture into nationality', (t) => {
  const h = harness(t);
  h.values.set(
    profileKey,
    JSON.stringify({
      name: 'Legacy name',
      country: 'mexico',
      likes: 'Old interests',
    }),
  );
  const profile = h.api.cachedProfile();
  assert.equal(profile.name, 'Legacy name');
  assert.equal(profile.country, 'mexico');
  assert.equal(profile.homeCountry, undefined);
  assert.equal(profile.bio, undefined);
});

void test('invalid submissions and server failures do not replace an existing cached profile', async (t) => {
  const h = harness(t);
  h.api.cacheProfile(own('Existing'));
  h.events.length = 0;
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return new Response('', { status: 503 });
  };
  await assert.rejects(h.api.saveRemoteProfile(own('')));
  assert.equal(calls, 0);
  await assert.rejects(h.api.saveRemoteProfile(own('New')));
  assert.equal(h.currentCache().name, 'Existing');
  assert.deepEqual(h.events, []);
});

void test('blocked browser storage keeps one authenticated session identity and still exposes the saved canonical profile', async (t) => {
  const h = harness(t, true),
    identities = [];
  global.fetch = async (_url, init) => {
    identities.push(new Headers(init.headers).get('Authorization'));
    return Response.json({ profile: own() });
  };
  await h.api.readRemoteProfile();
  const saved = await h.api.saveRemoteProfile(own());
  assert.equal(identities[0], identities[1]);
  assert.match(identities[0], /^Bearer [a-f0-9]{64}$/);
  assert.equal(saved.name, 'Akari');
  assert.equal(h.events.length, 1);
});
