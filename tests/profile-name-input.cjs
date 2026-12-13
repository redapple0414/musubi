/* oxlint-disable typescript/no-require-imports -- Controlled name-field integration with isolated React hooks and no microphone or network. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  Module = require('node:module'),
  ts = require('typescript'),
  React = require('react');
function compile(file, imports = {}, cache = new Map()) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  unit.require = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    if (name.endsWith('.css')) return {};
    if (name.startsWith('@/') || name.startsWith('.')) {
      const base = name.startsWith('@/')
        ? path.resolve(name.slice(2))
        : path.resolve(path.dirname(file), name);
      return compile(
        base.endsWith('.json') ? base : base + '.ts',
        imports,
        cache,
      );
    }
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
  cache.set(file, unit.exports);
  return unit.exports;
}
function harness(file, initial) {
  let value = initial,
    cursor = 0;
  const cells = [],
    saved = [];
  const hooks = {
    ...React,
    useState(initial) {
      const at = cursor++;
      if (!(at in cells)) cells[at] = initial;
      return [
        cells[at],
        (next) => {
          cells[at] = typeof next === 'function' ? next(cells[at]) : next;
        },
      ];
    },
    useRef(initial) {
      return (cells[cursor++] ||= { current: initial });
    },
    useLayoutEffect(effect) {
      effect();
    },
  };
  const imports = {
    react: hooks,
    './name-voice-field': { __esModule: true, default: 'NameVoiceField' },
    './country-select': { __esModule: true, default: 'CountrySelect' },
    './country-flag': { __esModule: true, default: 'CountryFlag' },
    './profile-avatar-picker': { __esModule: true, default: 'Avatar' },
    './social-profiles-editor': {
      __esModule: true,
      default: 'Socials',
      socialEditorCopy: { en: { invalid: 'Invalid' } },
    },
    './tartan-signature': {
      TartanSignature: 'Signature',
      weaveCopy: { en: { detail: 'Personal weave' } },
    },
    './ui/dialog': Object.fromEntries(
      ['Dialog', 'DialogContent', 'DialogTitle', 'DialogDescription'].map(
        (key) => [key, key],
      ),
    ),
  };
  const components = compile(path.resolve(file), imports);
  const Component = file.includes('scotland-connection')
    ? components.ScotlandFields
    : components.default;
  const find = (node, predicate) =>
    !React.isValidElement(node)
      ? []
      : [
          ...(predicate(node) ? [node] : []),
          ...React.Children.toArray(node.props.children).flatMap((child) =>
            find(child, predicate),
          ),
        ];
  const render = () => {
    cursor = 0;
    return Component({
      value,
      onChange: (next) => {
        value = next;
      },
      onSave: async (next) => {
        saved.push(next);
      },
      locale: 'en',
    });
  };
  return { render, find, saved, value: () => value };
}
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
void test('the own-profile name is typed text, preserves newer profile fields, and saves through existing validation', async () => {
  const initial = {
    country: 'scotland',
    name: 'Original',
    homeCountry: 'JP',
    bio: 'Hello',
    likes: 'Tea',
    wish: 'Learn',
    socials: [],
  };
  const h = harness('components/profile-editor.tsx', initial);
  let tree = h.render();
  const name = () =>
    h.find(
      tree,
      (node) => node.type === 'input' && node.props.autoComplete === 'name',
    )[0];
  const submit = () => tree.props.onSubmit({ preventDefault() {} });
  assert.equal(
    h.find(tree, (node) => node.type === 'NameVoiceField').length,
    0,
  );
  assert.equal(name().props.type, 'text');
  assert.equal(name().props.maxLength, 60);
  assert.equal(name().props.required, true);
  assert.equal(name().props.autoComplete, 'name');
  h.find(tree, (node) => node.type === 'CountrySelect')[0].props.onChange('IN');
  tree = h.render();
  name().props.onChange({ target: { value: 'مريم' } });
  tree = h.render();
  assert.deepEqual(h.value(), { ...initial, homeCountry: 'IN', name: 'مريم' });
  submit();
  await settle();
  assert.deepEqual(h.saved, [{ ...initial, homeCountry: 'IN', name: 'مريم' }]);
});
void test('a blank typed own-profile name cannot be saved, while the other profile fields stay intact', async () => {
  const initial = {
    country: 'japan',
    name: 'Original',
    homeCountry: 'JP',
    bio: 'Introduction',
    likes: 'Tea',
    wish: 'Learn',
    socials: [],
  };
  const h = harness('components/profile-editor.tsx', initial);
  let tree = h.render();
  h.find(
    tree,
    (node) => node.type === 'input' && node.props.autoComplete === 'name',
  )[0].props.onChange({ target: { value: '  ' } });
  tree = h.render();
  assert.equal(
    h.find(
      tree,
      (node) => node.type === 'button' && node.props.type === 'submit',
    )[0].props.disabled,
    true,
  );
  tree.props.onSubmit({ preventDefault() {} });
  await settle();
  assert.equal(h.saved.length, 0);
  assert.deepEqual(h.value(), { ...initial, name: '  ' });
});
void test('Scottish surname voice stays optional and changes neither clan choice nor region or weave version', () => {
  const initial = {
    surname: '',
    clan: 'Campbell',
    region: 'Argyll',
    weave: 'personal-v2',
  };
  const h = harness('components/scotland-connection.tsx', initial);
  const tree = h.render(),
    field = h.find(tree, (node) => node.type === 'NameVoiceField')[0];
  assert.ok(field);
  assert.equal(field.props.optional, true);
  assert.equal(field.props.required, undefined);
  assert.equal(field.props.maxLength, 80);
  field.props.onChange('O’Connor');
  assert.deepEqual(h.value(), { ...initial, surname: 'O’Connor' });
});
