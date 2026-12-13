/* oxlint-disable typescript/no-require-imports -- Real profile access rules plus isolated dialog lifecycle checks, without network requests. */
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const Module = require('node:module');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const environment = {};
const originalLoad = Module._load;
Module._load = function (request, parent, main) {
  if (request === 'cloudflare:workers') return { env: environment };
  return originalLoad.call(
    this,
    request.startsWith('@/') ? path.join(root, request.slice(2)) : request,
    parent,
    main,
  );
};
// oxlint-disable-next-line typescript/no-deprecated -- Test-only TypeScript loader with mocked Cloudflare bindings.
require.extensions['.ts'] = (unit, filename) =>
  unit._compile(
    ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    filename,
  );
const api = require(path.join(root, 'app/api/received/[id]/sender/route.ts'));
const { publishedProfile } = require(
  path.join(root, 'lib/published-profile.ts'),
);
const receiver = 'a'.repeat(64),
  sender = 'b'.repeat(64),
  stranger = 'c'.repeat(64);
const hash = (token) => createHash('sha256').update(token).digest('hex');
const savedId = '1'.repeat(32),
  sourceId = '2'.repeat(32);
const snapshot = {
  giver: 'Old shared name',
  giverProfile: { bio: 'Old shared bio', notes: 'PRIVATE_GIVER_NOTE' },
  giverSocials: [{ service: 'instagram', username: 'old.shared' }],
  name: 'Recipient',
  wish: 'PRIVATE_RECIPIENT_WISH',
  recipientCountry: 'PRIVATE_RECIPIENT_COUNTRY',
  notes: 'PRIVATE_ENCOUNTER_NOTE',
  photo: 'PRIVATE_PORTRAIT_KEY',
};
let db;
beforeEach(() => {
  db?.close();
  db = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync(path.join(root, 'drizzle'))
    .filter((file) => file.endsWith('.sql'))
    .sort())
    db.exec(fs.readFileSync(path.join(root, 'drizzle', file), 'utf8'));
  function statement(query, values = []) {
    return {
      bind(...args) {
        return statement(query, args);
      },
      async first() {
        return db.prepare(query).get(...values) || null;
      },
      async all() {
        return { results: db.prepare(query).all(...values) };
      },
    };
  }
  environment.DB = { prepare: (query) => statement(query) };
  environment.GIFTS = {};
  db.prepare(
    'INSERT INTO shared_gifts (id,owner,metadata,created) VALUES (?,?,?,?)',
  ).run(sourceId, hash(sender), JSON.stringify(snapshot), 1);
  db.prepare(
    'INSERT INTO received_gifts (id,owner,source,metadata,created) VALUES (?,?,?,?,?)',
  ).run(savedId, hash(receiver), sourceId, JSON.stringify(snapshot), 2);
});
function canonical(extra = {}) {
  const value = {
    name: 'Current sender',
    homeCountry: 'IN',
    bio: 'Current introduction',
    wish: 'A shared personal wish',
    socials: [{ service: 'instagram', username: 'current.sender' }],
    ...extra,
  };
  db.prepare(
    'INSERT OR REPLACE INTO profiles (owner,metadata,updated) VALUES (?,?,?)',
  ).run(hash(sender), JSON.stringify(value), 3);
  return value;
}
function connect() {
  const owners = [hash(receiver), hash(sender)].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  db.prepare(
    'INSERT INTO profile_connections (id,owner_a,owner_b,place,created,updated) VALUES (?,?,?,?,?,?)',
  ).run('3'.repeat(32), ...owners, 'Shared place', 3, 3);
}
function get(token = receiver, id = savedId) {
  return api.GET(
    new Request('https://musubi.test/api/received/' + id + '/sender', {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    }),
    { params: Promise.resolve({ id }) },
  );
}
void test('only the authenticated owner of the private received gift can view its sender profile', async () => {
  assert.equal((await get(null)).status, 401);
  assert.equal((await get(stranger)).status, 404);
  assert.equal((await get(receiver, '9'.repeat(32))).status, 404);
  assert.equal(api.POST, undefined);
  assert.equal(api.PUT, undefined);
});
void test('an existing peer connection shows the current canonical published profile, never private gift or encounter fields', async () => {
  canonical({
    notes: 'PRIVATE_PROFILE_NOTE',
    owner: hash(sender),
    photo: 'PRIVATE_PHOTO',
  });
  connect();
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  const body = await response.json();
  assert.deepEqual(body, {
    profile: {
      name: 'Current sender',
      homeCountry: 'IN',
      bio: 'Current introduction',
      wish: 'A shared personal wish',
      socials: [{ service: 'instagram', username: 'current.sender' }],
    },
  });
  const text = JSON.stringify(body);
  for (const privateValue of [
    'PRIVATE_',
    hash(sender),
    hash(receiver),
    'connection_id',
    'sender_owner',
    'Old shared bio',
    'Recipient',
  ])
    assert.equal(text.includes(privateValue), false, privateValue);
});
void test('country and wish are omitted unless an existing peer connection already shares them', async () => {
  canonical();
  const profile = (await (await get()).json()).profile;
  assert.equal(profile.name, 'Current sender');
  assert.equal(profile.bio, 'Current introduction');
  assert.equal(Object.hasOwn(profile, 'homeCountry'), false);
  assert.equal(Object.hasOwn(profile, 'wish'), false);
});
void test('clearing the canonical biography and SNS does not resurrect old gift snapshot data', async () => {
  canonical({ bio: '', avatar: '', socials: [], wish: '' });
  connect();
  const profile = (await (await get()).json()).profile;
  assert.equal(profile.name, 'Current sender');
  assert.equal(profile.bio, undefined);
  assert.equal(profile.avatar, undefined);
  assert.equal(profile.wish, undefined);
  assert.deepEqual(profile.socials, []);
});
void test('a revoked source keeps only its saved public snapshot and cannot reveal another profile', async () => {
  canonical();
  connect();
  db.prepare('DELETE FROM shared_gifts WHERE id=?').run(sourceId);
  const response = await get();
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).profile, {
    name: 'Old shared name',
    bio: 'Old shared bio',
    socials: [{ service: 'instagram', username: 'old.shared' }],
  });
});
void test('profile projection strips arbitrary avatars, unsafe SNS, identifiers and private notes', () => {
  const result = publishedProfile({
    name: 'Akari',
    bio: 'Hello',
    homeCountry: 'JP',
    wish: 'Keep learning',
    avatar: 'https://example.test/private-photo.jpg',
    socials: [{ service: 'unknown', username: 'x' }],
    owner: hash(sender),
    connection_id: 'secret',
    notes: 'PRIVATE_NOTE',
    photo: 'PRIVATE_PHOTO',
  });
  assert.deepEqual(result, { name: 'Akari', bio: 'Hello', socials: [] });
});

function uiHarness(loader = async () => ({ name: 'Current sender' })) {
  const cells = [],
    deadlines = new Map();
  let cursor = 0,
    sequence = 0,
    cleanup;
  const hooks = {
    ...React,
    useState(initial) {
      const index = cursor++;
      if (!(index in cells))
        cells[index] = typeof initial === 'function' ? initial() : initial;
      return [
        cells[index],
        (value) => {
          cells[index] =
            typeof value === 'function' ? value(cells[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in cells)) cells[index] = { current: initial };
      return cells[index];
    },
    useEffect(effect) {
      cleanup = effect();
    },
  };
  const dialogs = Object.fromEntries(
    [
      'Dialog',
      'DialogClose',
      'DialogContent',
      'DialogDescription',
      'DialogTitle',
      'DialogTrigger',
    ].map((name) => [name, name]),
  );
  const componentCache = new Map();
  function component(file, mockedHooks = false) {
    if (componentCache.has(file)) return componentCache.get(file);
    const unit = { exports: {} };
    const code = ts.transpileModule(
      fs.readFileSync(path.join(root, file), 'utf8'),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      },
    ).outputText;
    const localRequire = (name) => {
      if (name.endsWith('.css')) return {};
      if (name === 'react') return mockedHooks ? hooks : React;
      if (name === './ui/dialog') return dialogs;
      if (name === './sender-profile')
        return component('components/sender-profile.tsx');
      if (name === './country-flag')
        return component('components/country-flag.tsx');
      if (name === './social-links')
        return component('components/social-links.tsx');
      return require(
        name.startsWith('@/') ? path.join(root, name.slice(2)) : name,
      );
    };
    vm.runInNewContext('(function(require,module,exports){' + code + '\n})', {
      AbortController,
      Intl,
      setTimeout(callback) {
        const id = ++sequence;
        deadlines.set(id, callback);
        return id;
      },
      clearTimeout(id) {
        deadlines.delete(id);
      },
    })(localRequire, unit, unit.exports);
    componentCache.set(file, unit.exports);
    return unit.exports;
  }
  const ui = component('components/gift-sender-profile.tsx', true);
  function render() {
    cursor = 0;
    return ui.default({
      initial: { name: 'Old name', bio: 'Old introduction', socials: [] },
      locale: 'ja',
      loadProfile: loader,
    });
  }
  function find(element, type) {
    if (!React.isValidElement(element)) return null;
    if (element.type === type) return element;
    for (const child of React.Children.toArray(element.props.children)) {
      const found = find(child, type);
      if (found) return found;
    }
    return null;
  }
  return {
    ui,
    render,
    find,
    dialog: () => find(render(), dialogs.Dialog),
    currentProfile: () =>
      find(render(), ui.ReadonlyProfileContent).props.profile,
    timeout() {
      for (const callback of deadlines.values()) callback();
      deadlines.clear();
    },
    unmount: () => cleanup?.(),
  };
}
const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
void test('the sender name is a dialog trigger, and the read-only content exposes only safe published fields', () => {
  const h = uiHarness();
  const trigger = h.find(h.render(), 'DialogTrigger');
  assert.match(trigger.props['aria-label'], /Old name.*プロフィールを見る/);
  assert.equal(h.dialog().props.open, false);
  const html = renderToStaticMarkup(
    React.createElement(h.ui.ReadonlyProfileContent, {
      locale: 'ja',
      profile: {
        name: 'Akari <script>',
        bio: 'Hello & welcome',
        likes: 'Music & books',
        wish: 'Keep learning',
        homeCountry: 'JP',
        notes: 'PRIVATE_NOTE',
        photo: 'PRIVATE_PHOTO',
        owner: hash(sender),
        avatar: 'javascript:alert(1)',
        socials: [{ service: 'instagram', username: 'akari' }],
      },
    }),
  );
  assert.match(html, /Akari &lt;script&gt;/);
  assert.match(html, /Hello &amp; welcome/);
  assert.match(html, /好きなもの/);
  assert.match(html, /Music &amp; books/);
  assert.match(html, /Keep learning/);
  assert.match(html, /src="\/flags\/jp.svg"/);
  assert.match(html, /日本/);
  assert.match(html, /https:\/\/www.instagram.com\/akari\//);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.doesNotMatch(
    html,
    /PRIVATE_|javascript:|<input|<textarea|<form|<script|owner/,
  );
});
void test('the published country uses the shared local flag, while absent or undisclosed countries do not acquire an empty row', () => {
  const h = uiHarness();
  const render = (profile) =>
    renderToStaticMarkup(
      React.createElement(h.ui.ReadonlyProfileContent, {
        locale: 'ja',
        profile,
      }),
    );
  const full = render({ name: 'Alex', homeCountry: 'GB-SCT', likes: 'Music' });
  assert.match(full, /src="\/flags\/gb-sct.svg"/);
  assert.match(full, /スコットランド/);
  assert.match(full, /Music/);
  for (const profile of [
    { name: 'Alex' },
    { name: 'Alex', homeCountry: '' },
    { name: 'Alex', recipientCountry: 'JP', country: 'JP' },
  ]) {
    const html = render(profile);
    assert.doesNotMatch(
      html,
      /country-flag-image|readonly-profile-country|<dt>国/,
    );
    assert.match(html, /Alex/);
  }
});
void test('opening loads the current profile, and closing cancels it without applying a late response after reopen', async () => {
  const requests = [];
  const h = uiHarness(
    (signal) => new Promise((resolve) => requests.push({ signal, resolve })),
  );
  h.dialog().props.onOpenChange(true);
  await settle();
  assert.equal(h.dialog().props.open, true);
  assert.equal(requests.length, 1);
  h.dialog().props.onOpenChange(false);
  assert.equal(requests[0].signal.aborted, true);
  h.dialog().props.onOpenChange(true);
  await settle();
  assert.equal(requests.length, 2);
  requests[1].resolve({ name: 'Current profile', bio: 'New bio', socials: [] });
  await settle();
  assert.equal(h.currentProfile().name, 'Current profile');
  requests[0].resolve({ name: 'Stale response', notes: 'PRIVATE_NOTE' });
  await settle();
  assert.equal(h.currentProfile().name, 'Current profile');
  h.unmount();
});
void test('a stalled profile load stops waiting, remains closable, and a retry replaces the snapshot', async () => {
  const requests = [];
  const h = uiHarness(
    (signal) => new Promise((resolve) => requests.push({ signal, resolve })),
  );
  h.dialog().props.onOpenChange(true);
  await settle();
  h.timeout();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(h.dialog().props.open, true);
  const status = h.find(h.render(), 'DialogContent');
  const children = h.find(status, 'output').props.children;
  assert.equal(children[0], false, 'The loading text has stopped.');
  assert.ok(children[1]);
  h.dialog().props.onOpenChange(false);
  assert.equal(h.dialog().props.open, false);
  h.dialog().props.onOpenChange(true);
  await settle();
  requests[1].resolve({ name: 'Recovered profile', socials: [] });
  await settle();
  assert.equal(h.currentProfile().name, 'Recovered profile');
  requests[0].resolve({ name: 'Too late' });
  await settle();
  assert.equal(h.currentProfile().name, 'Recovered profile');
  h.unmount();
});
