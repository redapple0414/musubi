/* oxlint-disable typescript/no-require-imports -- Exercise receipt/profile sequencing and decorative animation with isolated React hooks, never live data. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const flush = () => new Promise((resolve) => setImmediate(resolve));
function compile(file, imports) {
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    if (name.endsWith('.css')) return {};
    return require(name);
  };
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
  return unit.exports;
}
function hooks() {
  const values = [],
    effects = [],
    cleanups = [];
  let cursor = 0;
  const equal = (a, b) =>
    a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const api = {
    useId() {
      const at = cursor++;
      if (!(at in values)) values[at] = 'gift-paint-' + at;
      return values[at];
    },
    useState(initial) {
      const at = cursor++;
      if (!(at in values))
        values[at] = typeof initial === 'function' ? initial() : initial;
      return [
        values[at],
        (next) => {
          values[at] = typeof next === 'function' ? next(values[at]) : next;
        },
      ];
    },
    useRef(initial) {
      const at = cursor++;
      if (!(at in values)) values[at] = { current: initial };
      return values[at];
    },
    useCallback(fn, deps) {
      const at = cursor++;
      if (!equal(values[at]?.deps, deps)) values[at] = { deps, fn };
      return values[at].fn;
    },
    useEffect(effect, deps) {
      const at = cursor++;
      if (!equal(values[at], deps)) {
        values[at] = deps;
        effects.push(() => {
          cleanups[at]?.();
          cleanups[at] = effect();
        });
      }
    },
  };
  return {
    api,
    render(fn) {
      cursor = 0;
      const tree = fn();
      effects.splice(0).forEach((effect) => effect());
      return tree;
    },
    unmount() {
      cleanups.forEach((cleanup) => cleanup?.());
    },
  };
}
function find(tree, type) {
  if (!React.isValidElement(tree)) return [];
  return [
    ...(tree.type === type ? [tree] : []),
    ...React.Children.toArray(tree.props.children).flatMap((child) =>
      find(child, type),
    ),
  ];
}
function receiver(t, options = {}) {
  const env = Object.fromEntries(
    ['window', 'document', 'fetch', 'setTimeout', 'clearTimeout'].map(
      (name) => [name, global[name]],
    ),
  );
  const timers = new Map();
  let serial = 0;
  global.setTimeout = (fn, delay) => {
    const id = ++serial;
    timers.set(id, { fn, delay });
    return id;
  };
  global.clearTimeout = (id) => timers.delete(id);
  const listeners = new Map();
  global.window = {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
  };
  global.document = {
    visibilityState: 'visible',
    documentElement: {},
    addEventListener() {},
    removeEventListener() {},
  };
  const gift = {
    name: 'Recipient',
    country: 'japan',
    giftType: 'kanji',
    design: { title: 'A gift' },
  };
  global.fetch = async () => Response.json(gift);
  let owner = 'first-owner';
  const requests = [],
    preferences = [];
  const h = hooks();
  class ProfileRegistrationRequired extends Error {
    constructor(profile) {
      super('profile');
      this.profile = profile;
    }
  }
  const text = {
    loading: 'Loading',
    shareTitle: 'Give',
    retry: 'Retry',
    sent: 'Sent',
    received: 'Received',
    saving: 'Saving',
    receive: 'Receive this gift',
    ready: 'A gift is waiting for you.',
    alreadyReceived: 'This gift has already been received.',
  };
  const copies = Object.fromEntries(
    ['en', 'ja', 'es', 'pt', 'hi'].map((locale) => [locale, text]),
  );
  const Receiver = compile('components/gift-receiver.tsx', {
    react: h.api,
    '@/lib/display-language': {
      initialDisplayLocale: () => 'en',
      DISPLAY_LANGUAGE_UPDATED: 'musubi-display-language-updated',
    },
    './native-link': { NativeLink: 'Link' },
    './header-actions': { HeaderActions: 'HeaderActions' },
    './daruma-share': { __esModule: true, default: 'DarumaShare' },
    './collection-gift-artwork': {
      CollectionGiftArtwork: 'Artwork',
      CollectionGiftDescription: 'Description',
    },
    './received-gift-actions': {
      __esModule: true,
      default: 'ReceivedGiftActions',
    },
    './gift-handoff-animation': { __esModule: true, default: 'Handoff' },
    './profile-registration': { __esModule: true, default: 'Registration' },
    '@/lib/recipient-profile-preflight': { ProfileRegistrationRequired },
    '@/lib/own-profile': { safeOwnProfile: (value) => value || null },
    '@/lib/profile-client': {
      readRemoteProfile: async () =>
        options.profile || { name: 'Recipient', homeCountry: 'MX' },
      saveRemoteProfile: async (profile) => profile,
    },
    '@/lib/recipient-onboarding': {
      initialRecipientLanguage: () => 'en',
      isRegistrationComplete: (profile) =>
        !!profile?.name && !!profile?.homeCountry,
      rememberRecipientProfile: (_profile, preferred) => {
        preferences.push(preferred);
        return { locale: preferred || 'en' };
      },
    },
    './gift-sender-profile': { __esModule: true, default: 'SenderProfile' },
    '@/lib/spoken-language': { normalizeSpokenLanguage: (value) => value },
    '@/lib/published-profile': { publishedProfile: (value) => value },
    './keepsake-ui': { useObjectURL: () => '', saveBlob() {} },
    '@/lib/i18n': {
      messages: copies,
      isLocale: (value) => Object.hasOwn(copies, value),
    },
    '@/lib/gift-catalog': { getGift: () => ({ name: 'Kanji' }) },
    '@/lib/gift-types': { resolveGiftType: () => 'kanji' },
    '@/lib/collection-i18n': { collectionMessages: copies },
    '@/lib/collection-detail-copy': { collectionDetailCopy: copies },
    '@/lib/keepsake-i18n': { keepsakeMessages: copies },
    '@/lib/keepsakes': {
      collectionFetch: async (url) =>
        url.startsWith('/api/received?giftId=')
          ? options.statusError
            ? Response.json({ code: options.statusError }, { status: 409 })
            : Response.json(
                options.status || {
                  canReceive: true,
                  profile: Object.hasOwn(options, 'profile')
                    ? options.profile
                    : { name: 'Recipient', homeCountry: 'MX' },
                },
              )
          : Response.json(gift),
      collectionKey: () => owner,
      idPattern: /^[a-f0-9]{32}$/,
      checked: async (value) => value,
    },
    '@/lib/received-auto-save': {
      queueAutoReceive() {},
      autoReceiveGift: () =>
        new Promise((resolve, reject) => requests.push({ resolve, reject })),
    },
  }).default;
  const props = { id: '1'.repeat(32), ...options.props };
  const render = () => h.render(() => Receiver(props));
  t.after(() => {
    h.unmount();
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete global[name];
      else global[name] = value;
    }
  });
  return {
    render,
    open: async () => {
      render();
      await flush();
      const button = find(render(), 'button').find(
        (node) => node.props.className === 'primary',
      );
      assert.ok(button, 'an explicit Receive action is available');
      assert.equal(button.props.disabled, false);
      button.props.onClick();
    },
    requests,
    timers,
    preferences,
    changeLanguage: (value) => {
      for (const listener of listeners.get('musubi-display-language-updated') ||
        [])
        listener(
          new CustomEvent('musubi-display-language-updated', { detail: value }),
        );
    },
    changeOwner: () => {
      owner = 'another-owner';
    },
    ProfileRegistrationRequired,
  };
}
const profile = { name: 'Recipient', homeCountry: 'MX' };
const result = { id: '2'.repeat(32), newlyReceived: true, profile };
void test('opening a new shared link only checks status until the user chooses Receive', async (t) => {
  const h = receiver(t);
  h.render();
  await flush();
  let tree = h.render();
  assert.equal(h.requests.length, 0);
  assert.equal(find(tree, 'Artwork').length, 0);
  assert.equal(find(tree, 'Description').length, 0);
  assert.equal(find(tree, 'h1').length, 0);
  for (const timer of h.timers.values()) timer.fn();
  assert.equal(
    h.requests.length,
    0,
    'focus/retry timers cannot claim an untouched gift',
  );
  find(tree, 'button')
    .find((node) => node.props.className === 'primary')
    .props.onClick();
  assert.equal(h.requests.length, 1);
  h.requests[0].resolve(result);
  await flush();
  tree = h.render();
  assert.equal(find(tree, 'Handoff').length, 1);
});
void test('a first recipient registers before an explicit receipt can be sent', async (t) => {
  const h = receiver(t, { profile: null });
  h.render();
  await flush();
  const tree = h.render();
  assert.equal(h.requests.length, 0);
  assert.equal(
    find(tree, 'button').find((node) => node.props.className === 'primary')
      .props.disabled,
    true,
  );
  await find(tree, 'Registration')[0].props.onSave(profile);
  assert.equal(
    h.requests.length,
    1,
    'confirming registration is an explicit receive action',
  );
});
void test('an already received status shows a clear message without exposing artwork or claiming', async (t) => {
  const h = receiver(t, { statusError: 'giftAlreadyReceived' });
  h.render();
  await flush();
  const tree = h.render();
  assert.equal(h.requests.length, 0);
  assert.equal(find(tree, 'Artwork').length, 0);
  assert.equal(find(tree, 'Description').length, 0);
  assert.equal(find(tree, 'Registration').length, 0);
  assert.equal(
    find(tree, 'p').some(
      (node) => node.props.children === 'This gift has already been received.',
    ),
    true,
  );
});
void test('losing a simultaneous receipt never reveals the gift and stops retrying', async (t) => {
  const h = receiver(t);
  await h.open();
  h.requests[0].reject(new Error('giftAlreadyReceived'));
  await flush();
  const tree = h.render();
  assert.equal(find(tree, 'Artwork').length, 0);
  assert.equal(find(tree, 'Handoff').length, 0);
  assert.equal(
    find(tree, 'p').some(
      (node) => node.props.children === 'This gift has already been received.',
    ),
    true,
  );
  for (const timer of h.timers.values()) timer.fn();
  assert.equal(h.requests.length, 1);
});
void test('a newly received gift celebrates only after required profile registration and dismisses once without repeating on rerender', async (t) => {
  const h = receiver(t);
  await h.open();
  assert.equal(h.requests.length, 1);
  await flush();
  assert.equal(
    find(h.render(), 'Artwork').length,
    0,
    'gift content must not flash before the receipt is known',
  );
  assert.equal(find(h.render(), 'h1').length, 0);
  assert.equal(find(h.render(), 'Description').length, 0);
  h.requests[0].resolve({ ...result, profile: { name: 'Recipient' } });
  await flush();
  let tree = h.render();
  assert.equal(find(tree, 'Handoff').length, 0);
  const registration = find(tree, 'Registration')[0];
  assert.ok(registration);
  assert.equal(find(tree, 'Artwork').length, 0);
  await registration.props.onSave(profile);
  tree = h.render();
  assert.equal(find(tree, 'Registration').length, 0);
  assert.equal(find(tree, 'Handoff').length, 1);
  assert.equal(
    h.requests.length,
    1,
    'registration must not create a duplicate receipt',
  );
  assert.equal(find(tree, 'Artwork').length, 0, 'the knot is still tied');
  assert.equal(
    find(tree, 'Description').length,
    0,
    'the tied cords also hide the translated explanation',
  );
  assert.equal(find(tree, 'h1').length, 0, 'the tied cords hide the gift name');
  const unopenedBack = find(tree, 'Link').find((link) =>
    link.props.className?.includes('collection-gift-back'),
  );
  assert.equal(unopenedBack.props.href, '/received?lang=en');
  find(tree, 'Handoff')[0].props.onOpen();
  tree = h.render();
  assert.equal(
    find(tree, 'Artwork').length,
    1,
    'artwork appears only after the knot loosens',
  );
  const heading = find(tree, 'div').find((node) =>
    node.props.className?.includes('collection-gift-heading back-title-row'),
  );
  const headingChildren = React.Children.toArray(heading.props.children);
  assert.deepEqual(
    headingChildren.map((node) => node.type),
    ['Link', 'h1'],
  );
  assert.equal(headingChildren[0].props.href, '/received?lang=en');
  assert.equal(headingChildren[1].props.children, 'Kanji');
  assert.equal(find(tree, 'h1').length, 1);
  const description = find(tree, 'Description')[0];
  assert.equal(description.props.compactSummary, true);
  assert.equal(description.props.gift, find(tree, 'Artwork')[0].props.gift);
  const summaryWrapper = find(tree, 'div').find(
    (node) => node.props.className === 'result-compact',
  );
  assert.ok(summaryWrapper);
  assert.equal(find(summaryWrapper, 'Description').length, 1);
  assert.equal(
    find(summaryWrapper, 'h1').length,
    0,
    'compact styling is scoped to the explanation, not the existing title or profile',
  );
  assert.doesNotMatch(
    find(tree, 'article')[0].props.className,
    /result-compact/,
  );
  find(tree, 'Handoff')[0].props.onComplete();
  assert.equal(find(h.render(), 'Handoff').length, 0);
  assert.equal(
    find(h.render(), 'Artwork').length,
    1,
    'existing receipts skip the unwrapping wait',
  );
});
void test('failed required-profile preflight never celebrates; a successful retry after registration does', async (t) => {
  const h = receiver(t);
  await h.open();
  h.requests[0].reject(new h.ProfileRegistrationRequired(null));
  await flush();
  let tree = h.render();
  assert.equal(find(tree, 'Handoff').length, 0);
  await find(tree, 'Registration')[0].props.onSave(profile);
  assert.equal(h.requests.length, 2);
  h.requests[1].resolve(result);
  await flush();
  tree = h.render();
  assert.equal(find(tree, 'Handoff').length, 1);
});
void test('existing received copies never replay a reception animation', async (t) => {
  const h = receiver(t, { status: { id: result.id, profile } });
  h.render();
  await flush();
  assert.equal(h.requests.length, 0);
  assert.equal(find(h.render(), 'Handoff').length, 0);
  assert.equal(
    find(h.render(), 'Artwork').length,
    1,
    'existing receipts skip the unwrapping wait',
  );
});
void test('opening your own shared gift never celebrates a receipt', async (t) => {
  const h = receiver(t, {
    status: { ownGift: true, source: '1'.repeat(32), profile },
  });
  h.render();
  await flush();
  assert.equal(h.requests.length, 0);
  const tree = h.render();
  assert.equal(find(tree, 'Handoff').length, 0);
  const back = find(tree, 'Link').find((link) =>
    link.props.className?.includes('collection-gift-back'),
  );
  assert.equal(back.props.href, '/created/' + '1'.repeat(32) + '?lang=en');
  assert.equal(back.props['aria-label'], 'Sent');
  assert.equal(back.props.title, 'Sent');
});
void test('a saved private detail never claims or celebrates again', async (t) => {
  const h = receiver(t, { props: { privateCopy: true } });
  h.render();
  await flush();
  assert.equal(h.requests.length, 0);
  assert.equal(find(h.render(), 'Handoff').length, 0);
  const tree = h.render();
  assert.equal(find(tree, 'Artwork').length, 1);
  const description = find(tree, 'Description')[0];
  assert.equal(description.props.compactSummary, true);
  assert.equal(description.props.gift, find(tree, 'Artwork')[0].props.gift);
  const heading = find(tree, 'div').find((node) =>
    node.props.className?.includes('collection-gift-heading back-title-row'),
  );
  const headingChildren = React.Children.toArray(heading.props.children);
  assert.deepEqual(
    headingChildren.map((node) => node.type),
    ['Link', 'h1', 'ReceivedGiftActions'],
  );
  assert.equal(headingChildren[0].props.href, '/received?lang=en');
  assert.equal(headingChildren[0].props['aria-label'], 'Received');
  assert.equal(headingChildren[0].props.title, 'Received');
  assert.equal(headingChildren[2].props.id, '1'.repeat(32));
  assert.equal(find(tree, 'h1').length, 1);
});
void test('switching collection while receiving never celebrates the previous owner’s gift', async (t) => {
  const h = receiver(t);
  await h.open();
  h.changeOwner();
  h.requests[0].resolve(result);
  await flush();
  assert.equal(find(h.render(), 'Handoff').length, 0);
});
for (const mode of ['receive', 'give'])
  for (const reduced of [false, true])
    void test(
      mode +
        (reduced ? ' reduced-motion' : '') +
        ' animation uses its own artwork and cleaned-up brief timers',
      () => {
        const h = hooks(),
          timers = new Map(),
          cleared = new Set();
        let serial = 0,
          finished = 0,
          opened = 0;
        const original = Object.fromEntries(
          ['window', 'document', 'setTimeout', 'clearTimeout'].map((key) => [
            key,
            global[key],
          ]),
        );
        global.window = { matchMedia: () => ({ matches: reduced }) };
        global.document = { body: { portal: true } };
        global.setTimeout = (fn, delay) => {
          const id = ++serial;
          timers.set(id, { fn, delay });
          return id;
        };
        global.clearTimeout = (id) => cleared.add(id);
        try {
          const Animation = compile('components/gift-handoff-animation.tsx', {
            react: h.api,
            'react-dom': {
              createPortal: (child, target) => ({ child, target }),
            },
          }).default;
          const render = () =>
            h.render(() =>
              Animation({
                mode,
                onOpen: () => {
                  opened++;
                },
                onComplete: () => {
                  finished++;
                },
              }),
            );
          assert.equal(render(), null);
          const portal = render();
          assert.equal(portal.target, global.document.body);
          assert.equal(portal.child.props['aria-hidden'], 'true');
          assert.equal(
            portal.child.props.className,
            'gift-handoff-animation gift-handoff-' + mode,
          );
          const pieces = find(portal.child, 'span').map(
            (piece) => piece.props.className,
          );
          assert.ok(pieces.includes('gift-handoff-glow'));
          assert.ok(pieces.includes('gift-handoff-halo'));
          assert.ok(
            !pieces.some((piece) => /box|parcel|flight|spark/.test(piece)),
          );
          const surfaces = find(portal.child, 'svg');
          assert.equal(
            surfaces.length,
            1,
            'one continuous native ribbon scene',
          );
          assert.equal(surfaces[0].props.className, 'gift-handoff-ribbon');
          const cords = find(portal.child, 'path').filter((path) =>
            path.props.className?.includes('gift-handoff-cord '),
          );
          assert.equal(
            cords.length,
            4,
            'two cords with a fine satin highlight',
          );
          assert.ok(cords.every((path) => path.props.pathLength === '1'));
          const knot = find(portal.child, 'g').find(
            (group) => group.props.className === 'gift-handoff-knot',
          );
          assert.ok(
            knot,
            'a separate knot can tighten and loosen at the crossing',
          );
          assert.equal(
            find(portal.child, 'image').length,
            0,
            'cords are sharp local SVG at every screen size',
          );
          const duration = reduced ? 120 : mode === 'give' ? 1800 : 1900;
          const deadline = [...timers.values()].find(
            (timer) => timer.delay === duration,
          );
          assert.ok(deadline);
          if (mode === 'receive') {
            const reveal = [...timers.values()].find(
              (timer) => timer.delay === (reduced ? 0 : 1100),
            );
            assert.ok(reveal);
            assert.equal(opened, 0);
            assert.equal(finished, 0);
            reveal.fn();
            assert.equal(
              opened,
              1,
              'receiving exposes the artwork only once the knot has loosened',
            );
            assert.equal(finished, 0);
          } else assert.equal(timers.size, 1);
          deadline.fn();
          assert.equal(finished, 1);
          assert.equal(render(), null);
          h.unmount();
          assert.equal(cleared.size, timers.size);
          const css = fs.readFileSync('app/gift-handoff-animation.css', 'utf8');
          assert.match(css, /pointer-events: none/);
          assert.match(css, /prefers-reduced-motion: reduce/);
          assert.match(
            css,
            /gift-handoff-animation path\s*\{\s*animation: none !important/,
          );
          assert.match(
            css,
            /gift-handoff-receive \.gift-handoff-ribbon[\s\S]*?display: none/,
          );
          assert.match(css, /@keyframes gift-handoff-tie/);
          assert.match(css, /@keyframes gift-handoff-untie/);
          assert.match(css, /@keyframes gift-handoff-tighten/);
          assert.doesNotMatch(
            css,
            /gift-handoff-(?:box|lid|parcel|send|fly)|translateZ|rotateY/,
          );
          const untying = css.slice(
            css.indexOf('@keyframes gift-handoff-untie'),
            css.indexOf('@keyframes gift-handoff-release-left'),
          );
          assert.match(
            untying,
            /53%,\s*100%\s*\{\s*stroke-dashoffset: 1/,
            'the cords clear at 1007 ms, before the unchanged 1100 ms artwork reveal',
          );
        } finally {
          for (const [key, value] of Object.entries(original)) {
            if (value === undefined) delete global[key];
            else global[key] = value;
          }
        }
      },
    );
void test('a failed explicit receipt keeps artwork hidden and a successful retry unwraps it', async (t) => {
  const h = receiver(t);
  await h.open();
  h.requests[0].reject(new Error('offline'));
  await flush();
  assert.equal(find(h.render(), 'Artwork').length, 0);
  [...h.timers.values()].find((timer) => timer.delay === 1500).fn();
  assert.equal(h.requests.length, 2);
  h.requests[1].resolve(result);
  await flush();
  const tree = h.render();
  assert.equal(find(tree, 'Artwork').length, 0);
  assert.equal(find(tree, 'Handoff').length, 1);
  find(tree, 'Handoff')[0].props.onOpen();
  assert.equal(find(h.render(), 'Artwork').length, 1);
});
void test('the Give dialog celebrates only after a usable link exists; received detail keeps feedback in the menu only', () => {
  const share = fs.readFileSync('components/keepsake-ui.tsx', 'utf8');
  assert.match(
    share,
    /open && id && <GiftHandoffAnimation key=\{id\} mode="give"/,
  );
  const receiver = fs.readFileSync('components/gift-receiver.tsx', 'utf8');
  assert.doesNotMatch(receiver, /FeedbackButton|result-feedback/);
  assert.doesNotMatch(receiver, /mode="give"/);
  assert.doesNotMatch(receiver, /className="collection-gift-name"/);
  assert.match(
    receiver,
    /<CollectionGiftDescription\s+compactSummary\s+gift=\{gift\}\s+locale=\{locale\}/,
  );
});

void test('an explicit registration language survives the pending receipt and profile save without changing the seed', async (t) => {
  const h = receiver(t);
  await h.open();
  h.changeLanguage('hi');
  h.requests[0].resolve({ ...result, profile: { name: 'Seed name' } });
  await flush();
  let tree = h.render();
  assert.equal(find(tree, 'Registration')[0].props.locale, 'hi');
  assert.deepEqual(find(tree, 'Registration')[0].props.initial, {
    name: 'Seed name',
  });
  assert.equal(h.preferences.at(-1), 'hi');
  h.changeLanguage('unsupported');
  tree = h.render();
  assert.equal(find(tree, 'Registration')[0].props.locale, 'hi');
  await find(tree, 'Registration')[0].props.onSave({
    name: 'Seed name',
    homeCountry: 'MX',
  });
  tree = h.render();
  assert.equal(h.preferences.at(-1), 'hi');
  assert.equal(find(tree, 'Registration').length, 0);
  assert.ok(
    find(tree, 'Link').some((link) => link.props.href === '/received?lang=hi'),
  );
  assert.equal(h.requests.length, 1);
});
