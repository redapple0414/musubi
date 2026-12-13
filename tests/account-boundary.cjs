/* oxlint-disable typescript/no-require-imports -- Account UI and stale requests use isolated React hooks, without browser identity or live data. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const flush = () => new Promise((resolve) => setImmediate(resolve));
function compile(file, imports = {}) {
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
const { accountCopy } = compile('lib/account-copy.ts');
const { CollectionVisibilityContext } = compile(
  'lib/collection-visibility-context.ts',
  { react: React },
);
function dialogWhenSuspended(suspended) {
  const { Dialog } = compile('components/ui/dialog.tsx', {
    react: {
      ...React,
      useContext: (context) => {
        assert.equal(context, CollectionVisibilityContext);
        return suspended;
      },
    },
    '@base-ui/react/dialog': { Dialog: { Root: 'base-ui-dialog' } },
    '@/lib/utils': { cn: (...classes) => classes.join(' ') },
    '@/components/ui/button': { Button: 'button' },
    'lucide-react': { XIcon: 'svg' },
    '@/lib/collection-visibility-context': { CollectionVisibilityContext },
  });
  return Dialog({
    open: true,
    children: React.createElement('private-modal', null, 'PRIVATE_MODAL_NAME'),
  });
}
function hooks() {
  const values = [],
    effects = [],
    cleanups = [];
  let cursor = 0;
  const equal = (a, b) =>
    a &&
    b &&
    a.length === b.length &&
    a.every((value, index) => Object.is(value, b[index]));
  const api = {
    ...React,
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
function find(tree, predicate) {
  if (!React.isValidElement(tree)) return [];
  return [
    ...(predicate(tree) ? [tree] : []),
    ...React.Children.toArray(tree.props.children).flatMap((child) =>
      find(child, predicate),
    ),
  ];
}
function status(scope = 'a'.repeat(64), extra = {}) {
  return {
    signedIn: true,
    connected: true,
    browserLinked: true,
    browserConflict: false,
    requiresSignIn: false,
    scope,
    displayName: 'PRIVATE_ACCOUNT_NAME',
    localProfile: { name: 'PRIVATE_LOCAL_NAME' },
    profile: { name: 'PRIVATE_PROFILE_NAME' },
    ...extra,
  };
}
function boundary(t, options = {}) {
  const previous = global.window;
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
  const h = hooks(),
    requests = [],
    scopes = [],
    imported = [],
    synchronized = [];
  let own = 'browser';
  const Boundary = compile('components/account-boundary.tsx', {
    react: h.api,
    '@/lib/collection-visibility-context': { CollectionVisibilityContext },
    'next/navigation': { usePathname: () => options.path || '/' },
    '@/lib/account-client': {
      accountRequest: (connect = false) =>
        new Promise((resolve, reject) =>
          requests.push({ connect, resolve, reject }),
        ),
    },
    '@/lib/account-copy': { accountCopy },
    '@/lib/keepsakes': {
      collectionKey: () => own,
      configureCollectionScope: (scope) => {
        scopes.push(scope);
        own = scope;
      },
    },
    '@/lib/display-language': {
      initialDisplayLocale: () => 'en',
      DISPLAY_LANGUAGE_UPDATED: 'musubi-display-language-updated',
    },
    '@/lib/storage': {
      PRIVATE_SYNC_UPDATED: 'private-sync-updated',
      prepareBrowserGifts: async () => {},
      importBrowserGifts: async () => imported.push(own),
      synchronizePrivateGifts: async () => synchronized.push(own),
    },
  }).default;
  const child = React.createElement(
    'private-content',
    null,
    'PRIVATE_CHILD_NAME',
  );
  const render = () => h.render(() => Boundary({ children: child }));
  const context = (tree) =>
    find(tree, (node) => typeof node.props.value?.refresh === 'function')[0]
      .props.value;
  t.after(() => {
    h.unmount();
    if (previous === undefined) delete global.window;
    else global.window = previous;
  });
  return {
    render,
    context,
    requests,
    scopes,
    imported,
    synchronized,
    privateChild: child,
    unmount: () => h.unmount(),
  };
}

test('account checks hide inline private content and unmount BaseUI portals without discarding parent state', async (t) => {
  const h = boundary(t);
  const suspended = (tree) =>
    find(tree, (node) => node.type === CollectionVisibilityContext.Provider)[0]
      .props.value;
  const contentWrapper = (tree) =>
    find(
      tree,
      (node) => node.type === 'div' && node.props.children === h.privateChild,
    )[0];
  let tree = h.render();
  assert.equal(find(tree, (node) => node.type === 'private-content').length, 0);
  assert.equal(dialogWhenSuspended(suspended(tree)), null);
  h.requests[0].resolve(status());
  await flush();
  tree = h.render();
  assert.equal(find(tree, (node) => node.type === 'private-content').length, 1);
  const originalWrapper = contentWrapper(tree);
  assert.equal(dialogWhenSuspended(suspended(tree)).type, 'base-ui-dialog');
  const checking = h.context(tree).refresh();
  tree = h.render();
  const wrapper = contentWrapper(tree);
  assert.ok(
    wrapper,
    'parent state remains mounted during a same-account recheck',
  );
  assert.equal(wrapper.key, originalWrapper.key);
  assert.equal(wrapper.props.inert, true);
  assert.equal(wrapper.props.style.visibility, 'hidden');
  assert.equal(
    dialogWhenSuspended(suspended(tree)),
    null,
    'the actual shared Dialog must remove BaseUI portal and focus trap',
  );
  h.requests[1].reject(new Error('offline'));
  await checking;
  tree = h.render();
  assert.equal(h.context(tree).failed, true);
  assert.equal(dialogWhenSuspended(suspended(tree)), null);
  const retry = h.context(tree).refresh();
  h.requests[2].resolve(status());
  await retry;
  tree = h.render();
  assert.equal(contentWrapper(tree).key, originalWrapper.key);
  assert.equal(dialogWhenSuspended(suspended(tree)).type, 'base-ui-dialog');
});

test('a late connect response cannot configure or import the previous scope after a newer refresh', async (t) => {
  const h = boundary(t);
  h.render();
  h.requests[0].resolve(status());
  await flush();
  let tree = h.render();
  const connecting = h.context(tree).connect();
  const checking = h.context(h.render()).refresh();
  assert.equal(h.requests[1].connect, true);
  assert.equal(h.requests[2].connect, false);
  const current = 'b'.repeat(64);
  h.requests[2].resolve(status(current));
  await checking;
  const imported = h.imported.length;
  h.requests[1].resolve(status('c'.repeat(64)));
  await connecting;
  tree = h.render();
  assert.equal(h.context(tree).status.scope, current);
  assert.equal(h.scopes.at(-1), current);
  assert.equal(h.scopes.includes('c'.repeat(64)), false);
  assert.equal(h.imported.length, imported);
});

test('unmount invalidates a pending account connection before any collection configuration', async (t) => {
  const h = boundary(t, { path: '/account' });
  const connecting = h.context(h.render()).connect();
  h.unmount();
  h.requests[1].resolve(status());
  await connecting;
  assert.deepEqual(h.scopes, []);
});

function accountPage(value) {
  const h = hooks();
  const Page = compile('components/account-page.tsx', {
    react: h.api,
    'lucide-react': Object.fromEntries(
      ['CheckCircle2', 'ChevronLeft', 'Link2', 'RefreshCw'].map((name) => [
        name,
        () => React.createElement('svg'),
      ]),
    ),
    './account-boundary': { useAccount: () => value },
    '@/lib/account-copy': { accountCopy },
    '@/lib/i18n': {
      isLocale: (locale) => ['en', 'ja', 'es', 'pt', 'hi'].includes(locale),
    },
    '@/lib/display-language': { setDisplayLocale() {} },
  }).default;
  return h.render(Page);
}
test('account page never renders old account/profile names during rechecks or errors', () => {
  for (const state of [
    { loading: true, failed: false },
    { loading: false, failed: true },
  ]) {
    const tree = accountPage({
      status: status(),
      locale: 'en',
      syncState: 'idle',
      ...state,
    });
    assert.doesNotMatch(
      renderToStaticMarkup(tree),
      /PRIVATE_(?:ACCOUNT|LOCAL|PROFILE)_NAME/,
    );
  }
});

test('new browsers return to musubi without a sign-in or connection step', () => {
  for (const locale of ['ja', 'en', 'es', 'pt', 'hi']) {
    const tree = accountPage({
      status: status('a'.repeat(64), {
        signedIn: false,
        connected: false,
        browserLinked: false,
        localProfile: null,
        profile: null,
        displayName: undefined,
      }),
      locale,
      loading: false,
      failed: false,
      syncState: 'idle',
    });
    const links = find(tree, (node) => node.type === 'a');
    assert.ok(links.some((link) => link.props.href === '/?lang=' + locale));
    assert.equal(
      links.some((link) => link.props.href.startsWith('/signin-with-chatgpt')),
      false,
    );
    assert.equal(find(tree, (node) => node.type === 'button').length, 0);
  }
  const h = hooks();
  let profileReads = 0;
  const Gate = compile('components/app-profile-gate.tsx', {
    react: h.api,
    'next/navigation': { usePathname: () => '/account' },
    '@/lib/display-language': {
      initialDisplayLocale: () => 'en',
      DISPLAY_LANGUAGE_UPDATED: 'musubi-display-language-updated',
    },
    '@/lib/i18n': {},
    '@/lib/own-profile': { isCompleteOwnProfile: () => false },
    '@/lib/profile-client': {
      readRemoteProfile: async () => {
        profileReads++;
        return null;
      },
    },
    './profile-registration': { __esModule: true, default: 'Registration' },
  }).default;
  const previous = global.window;
  global.window = { addEventListener() {}, removeEventListener() {} };
  try {
    const tree = h.render(() =>
      Gate({ children: React.createElement('account-content') }),
    );
    assert.equal(
      find(tree, (node) => node.type === 'account-content').length,
      1,
    );
    assert.equal(find(tree, (node) => node.type === 'Registration').length, 0);
    assert.equal(profileReads, 0);
  } finally {
    h.unmount();
    if (previous === undefined) delete global.window;
    else global.window = previous;
  }
});

test('previously connected data stays hidden and retains a top-level recovery link', async (t) => {
  for (const reason of [
    { requiresSignIn: true, signedIn: false },
    { browserConflict: true, signedIn: true },
  ]) {
    await t.test(Object.keys(reason)[0], async (t) => {
      const previous = status('a'.repeat(64), {
        connected: false,
        browserLinked: false,
        ...reason,
      });
      const h = boundary(t);
      h.render();
      h.requests[0].resolve(previous);
      await flush();
      const tree = h.render();
      assert.equal(
        find(tree, (node) => node.type === 'private-content').length,
        0,
      );
      const page = accountPage({
        status: previous,
        locale: 'en',
        loading: false,
        failed: false,
        syncState: 'idle',
      });
      for (const view of [tree, page]) {
        const recovery = find(
          view,
          (node) =>
            node.type === 'a' &&
            node.props.href.startsWith('/signin-with-chatgpt'),
        )[0];
        assert.ok(recovery);
        assert.equal(recovery.props.target, '_top');
        assert.equal(
          new URL(
            'https://musubi.example' + recovery.props.href,
          ).searchParams.get('return_to'),
          '/account?lang=en',
        );
        assert.doesNotMatch(
          renderToStaticMarkup(view),
          /PRIVATE_(?:ACCOUNT|LOCAL|PROFILE|CHILD)_NAME/,
        );
      }
    });
  }
});
