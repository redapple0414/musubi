/* oxlint-disable typescript/no-require-imports -- Isolated collection lifecycle tests without a browser or external requests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const Module = require('node:module');
const React = require('react');
function compile(file, imports = {}) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    throw Error('Unexpected import ' + name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  return unit.exports;
}
const helper = compile('lib/encounter-gifts.ts', {
  './keepsakes': { idPattern: /^[a-f0-9]{32}$/ },
});
const id = '1'.repeat(32);
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
function harness({
  fetch = async () => Response.json({ created: [], received: [] }),
  read = async () => [],
} = {}) {
  let owner = 'owner-a',
    cursor = 0,
    serial = 0,
    visibleCallback;
  const cells = [],
    effects = [],
    listeners = new Map(),
    timers = new Map(),
    requests = [],
    urls = [],
    revoked = [];
  const window = {
    addEventListener(name, callback) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(callback);
    },
    removeEventListener(name, callback) {
      listeners.get(name)?.delete(callback);
    },
  };
  const hooks = {
    ...React,
    useState(initial) {
      const at = cursor++;
      if (!(at in cells))
        cells[at] = typeof initial === 'function' ? initial() : initial;
      return [
        cells[at],
        (next) => {
          cells[at] = typeof next === 'function' ? next(cells[at]) : next;
        },
      ];
    },
    useRef(initial) {
      const at = cursor++;
      if (!(at in cells)) cells[at] = { current: initial };
      return cells[at];
    },
    useEffect(effect, deps) {
      const at = cursor++,
        previous = cells[at];
      if (
        !previous ||
        deps.some((value, index) => value !== previous.deps[index])
      ) {
        effects.push(() => {
          previous?.cleanup?.();
          cells[at] = { deps, cleanup: effect() };
        });
      }
    },
  };
  const unit = { exports: {} };
  const code = ts.transpileModule(
    fs.readFileSync('components/encounter-gift-history.tsx', 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const load = (name) => {
    if (name.endsWith('.css')) return {};
    if (name === 'react') return hooks;
    if (name === '@/lib/keepsakes')
      return {
        collectionKey: () => owner,
        collectionFetch: (url, init) => {
          requests.push({ url, init, owner });
          return fetch(url, init);
        },
        checked: (response) => {
          if (!response.ok) throw Error('cloudError');
          return response;
        },
      };
    if (name === '@/lib/storage') return { readGifts: read };
    if (name === '@/lib/profile-client')
      return { PROFILE_UPDATED: 'profile-updated' };
    if (name === '@/lib/encounter-gifts') return helper;
    return require(name);
  };
  vm.runInNewContext('(function(require,module,exports){' + code + '\n})', {
    AbortController,
    Intl,
    encodeURIComponent,
    window,
    URL: {
      createObjectURL(blob) {
        const url = 'blob:' + urls.length;
        urls.push({ url, blob });
        return url;
      },
      revokeObjectURL: (url) => revoked.push(url),
    },
    IntersectionObserver: class {
      constructor(callback) {
        visibleCallback = callback;
      }
      observe() {}
      disconnect() {}
    },
    setTimeout(callback) {
      const key = ++serial;
      timers.set(key, callback);
      return key;
    },
    clearTimeout: (key) => timers.delete(key),
  })(load, unit, unit.exports);
  const find = (element, predicate) => {
    if (!React.isValidElement(element)) return [];
    return [
      ...(predicate(element) ? [element] : []),
      ...React.Children.toArray(element.props.children).flatMap((child) =>
        find(child, predicate),
      ),
    ];
  };
  function render(card) {
    cursor = 0;
    const tree = card
      ? unit.exports.EncounterHistoryCard(card)
      : unit.exports.default({ encounterId: id, locale: 'ja' });
    while (effects.length) effects.shift()();
    return tree;
  }
  return {
    render,
    find,
    requests,
    urls,
    revoked,
    cells,
    changeOwner(next) {
      owner = next;
      for (const callback of listeners.get('storage') || []) callback();
    },
    visible() {
      visibleCallback?.([{ isIntersecting: true }]);
    },
    timeout() {
      for (const callback of timers.values()) callback();
      timers.clear();
    },
    unmount() {
      for (const item of cells) item?.cleanup?.();
    },
    giftElements(tree) {
      return find(
        tree,
        (element) => element.type === unit.exports.EncounterHistoryCard,
      );
    },
    selectReceived(tree) {
      const button = find(
        tree,
        (element) =>
          element.type === 'button' &&
          element.props['aria-pressed'] !== undefined,
      )[1];
      button.props.onClick();
    },
  };
}
void test('a person history merges local unshared gifts, deduplicates cloud copies and switches to received gift links', async () => {
  const shared = '2'.repeat(32),
    received = '3'.repeat(32);
  const h = harness({
    read: async () => [
      {
        id: 'local',
        encounterId: id,
        sharedId: shared,
        input: { country: 'japan', name: 'Sam' },
        design: { title: 'Personal' },
        created: 3,
      },
    ],
    fetch: async () =>
      Response.json({
        created: [
          {
            id: shared,
            encounter: id,
            title: 'Cloud',
            country: 'japan',
            created: 2,
            image: false,
          },
        ],
        received: [
          {
            id: received,
            title: 'From them',
            country: 'japan',
            created: 4,
            image: false,
          },
        ],
      }),
  });
  h.render();
  await settle();
  let tree = h.render();
  assert.deepEqual(
    h.giftElements(tree).map((element) => element.props.gift.id),
    ['local'],
  );
  h.selectReceived(tree);
  tree = h.render();
  assert.equal(h.giftElements(tree)[0].props.received, true);
  assert.equal(h.giftElements(tree)[0].props.gift.id, received);
  h.unmount();
});
void test('slow history loads stop waiting and remain retryable, while late responses cannot restore old cards after an owner switch', async () => {
  const response = deferred(),
    local = deferred();
  const h = harness({
    read: () => local.promise,
    fetch: () => response.promise,
  });
  h.render();
  h.timeout();
  let tree = h.render();
  assert.equal(h.requests[0].init.signal.aborted, true);
  assert.equal(h.find(tree, (element) => element.type === 'output').length, 0);
  assert.ok(
    h
      .find(tree, (element) => element.type === 'button')
      .some((element) => element.props.children === '再試行'),
  );
  h.changeOwner('owner-b');
  response.resolve(
    Response.json({
      created: [
        {
          id: '2'.repeat(32),
          encounter: id,
          title: 'Private old gift',
          country: 'japan',
          created: 1,
          image: false,
        },
      ],
      received: [],
    }),
  );
  local.resolve([
    {
      id: 'local',
      encounterId: id,
      input: { country: 'japan', name: 'Old person' },
      design: { title: 'Old private gift' },
      created: 2,
    },
  ]);
  await settle();
  tree = h.render();
  assert.deepEqual(h.giftElements(tree), []);
  assert.equal(h.find(tree, (element) => element.type === 'output').length, 0);
  h.unmount();
});
void test('owner changes remove already-rendered private cards and a component close aborts pending work', async () => {
  const h = harness({
    fetch: async () =>
      Response.json({
        created: [
          {
            id: '2'.repeat(32),
            encounter: id,
            title: 'Private gift',
            country: 'japan',
            created: 1,
            image: false,
          },
        ],
        received: [],
      }),
  });
  h.render();
  await settle();
  assert.equal(h.giftElements(h.render()).length, 1);
  h.changeOwner('owner-b');
  assert.equal(h.giftElements(h.render()).length, 0);
  h.unmount();
  assert.equal(h.requests[0].init.signal.aborted, true);
});
void test('private media links use the correct detail route, revoke local image URLs and never lazy-load under another collection owner', async () => {
  const gift = {
    id: '2'.repeat(32),
    title: 'Gift',
    country: 'japan',
    created: 1,
    image: true,
  };
  const h = harness();
  let tree = h.render({
    gift: { ...gift, localImage: new Blob(['private']) },
    received: false,
    locale: 'pt',
  });
  tree = h.render({
    gift: { ...gift, localImage: h.urls[0].blob },
    received: false,
    locale: 'pt',
  });
  assert.equal(tree.props.href, '/created/' + gift.id + '?lang=pt');
  assert.equal(h.urls.length, 1);
  h.changeOwner('owner-b');
  assert.deepEqual(h.revoked, ['blob:0']);
  assert.equal(
    h.find(
      h.render({
        gift: { ...gift, localImage: h.urls[0].blob },
        received: false,
        locale: 'pt',
      }),
      (element) => element.type === 'img',
    ).length,
    0,
  );
  h.unmount();
  const lazy = harness();
  tree = lazy.render({ gift, received: true, locale: 'ja' });
  tree.props.ref.current = {};
  // Remount with a ref already assigned, as React does before running passive effects.
  lazy.unmount();
  const pending = deferred(),
    media = harness({ fetch: () => pending.promise });
  media.cells[1] = { current: {} };
  tree = media.render({ gift, received: true, locale: 'ja' });
  assert.equal(tree.props.href, '/received/' + gift.id + '?lang=ja');
  media.changeOwner('owner-b');
  media.visible();
  assert.equal(media.requests.length, 0);
  media.unmount();
});

void test('person-history cards show only artwork and date while retaining descriptive accessible links for created and received gifts', () => {
  const gift = {
    id: '2'.repeat(32),
    title: 'もなりざへ、花咲くカラベラ',
    country: 'mexico',
    created: 1704067200000,
    image: true,
    localImage: new Blob(['artwork']),
  };
  for (const locale of ['ja', 'en', 'es', 'pt', 'hi'])
    for (const received of [false, true]) {
      const h = harness();
      const props = { gift, received, locale };
      h.render(props);
      const tree = h.render(props);
      assert.equal(
        tree.props.href,
        '/' +
          (received ? 'received/' : 'created/') +
          gift.id +
          '?lang=' +
          locale,
      );
      const date = h.find(tree, (element) => element.type === 'time')[0];
      assert.equal(date.props.dateTime, '2024-01-01T00:00:00.000Z');
      assert.ok(date.props.children.trim());
      assert.equal(
        tree.props['aria-label'],
        gift.title + ' · ' + date.props.children,
      );
      assert.equal(
        h.find(tree, (element) => element.props.children === gift.title).length,
        0,
        'the generated title remains accessible without a visible title row',
      );
      assert.equal(h.find(tree, (element) => element.type === 'img').length, 1);
      assert.equal(gift.title, 'もなりざへ、花咲くカラベラ');
      assert.equal(h.requests.length, 0);
      h.unmount();
    }
});
