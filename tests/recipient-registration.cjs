/* oxlint-disable typescript/no-require-imports -- Required first-receipt registration fields with isolated UI hooks. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');
const React = require('react');
function modules() {
  const cache = new Map();
  function load(file) {
    if (file.endsWith('.json'))
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    if (cache.has(file)) return cache.get(file).exports;
    const unit = new Module(file);
    cache.set(file, unit);
    unit.require = (name) =>
      load(
        path.resolve(
          path.dirname(file),
          name.endsWith('.json') ? name : name + '.ts',
        ),
      );
    unit._compile(
      ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
    return unit.exports;
  }
  return load;
}
const load = modules();
const { recipientProfileSeed } = load(
  path.resolve('lib/recipient-profile-seed.ts'),
);
const { isCompleteOwnProfile, REQUIRE_HOME_COUNTRY } = load(
  path.resolve('lib/own-profile.ts'),
);
function formHarness(initial, options = {}) {
  const cells = [];
  let cursor = 0;
  const unit = new Module('recipient-registration-tests');
  const choices = [];
  unit.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (name === 'react')
      return {
        ...React,
        useEffect() {},
        useRef(value) {
          const at = cursor++;
          if (!(at in cells)) cells[at] = { current: value };
          return cells[at];
        },
        useState(value) {
          const at = cursor++;
          if (!(at in cells))
            cells[at] = typeof value === 'function' ? value() : value;
          return [
            cells[at],
            (next) => {
              cells[at] = typeof next === 'function' ? next(cells[at]) : next;
            },
          ];
        },
      };
    if (name === './ui/dialog')
      return Object.fromEntries(
        ['Dialog', 'DialogContent', 'DialogDescription', 'DialogTitle'].map(
          (name) => [name, name],
        ),
      );
    if (name === './country-select')
      return { __esModule: true, default: 'CountrySelect' };
    if (name === '@/lib/display-language')
      return { setDisplayLocale: (locale) => choices.push(locale) };
    if (name.startsWith('@/')) return load(path.resolve(name.slice(2) + '.ts'));
    return require(name);
  };
  unit._compile(
    ts.transpileModule(
      fs.readFileSync('components/profile-registration.tsx', 'utf8'),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      },
    ).outputText,
    'recipient-registration.js',
  );
  const saved = [];
  const find = (node, predicate) =>
    !React.isValidElement(node)
      ? []
      : [
          ...(predicate(node) ? [node] : []),
          ...React.Children.toArray(node.props.children).flatMap((child) =>
            find(child, predicate),
          ),
        ];
  const harness = {
    saved,
    choices,
    find,
    render() {
      cursor = 0;
      return unit.exports.default({
        initial,
        locale: options.locale || 'ja',
        onSave: async (value) => saved.push(value),
      });
    },
  };
  harness.choose = (locale) => {
    const tree = harness.render();
    const option = find(
      tree,
      (node) => node.type === 'button' && node.props.lang === locale,
    )[0];
    assert.ok(option, 'an explicit language option is available');
    option.props.onClick();
    return harness.render();
  };
  return harness;
}
void test('a legacy seed with personal fields is projected to name and country before deciding whether registration is required', () => {
  const seed = recipientProfileSeed({
    name: 'Legacy recipient',
    homeCountry: 'Mexico',
    likes: 'No copy',
    wish: 'No copy',
    bio: 'No copy',
    avatar: 'No copy',
    socials: [{ service: 'instagram', username: 'no.copy' }],
    spokenLanguage: 'ja-JP',
  });
  assert.deepEqual(seed, { name: 'Legacy recipient', homeCountry: 'MX' });
  assert.equal(isCompleteOwnProfile(seed), true);
  assert.deepEqual(
    recipientProfileSeed(
      { name: ' ', homeCountry: 'not a country', likes: 'No copy' },
      'Fallback gift name',
    ),
    { name: 'Fallback gift name' },
  );
});
void test('a missing country in an old gift requests country only in Intl, retains its name, and never submits a guessed country', async () => {
  const initial = recipientProfileSeed({
    name: 'Legacy recipient',
    likes: 'Do not copy',
  });
  assert.equal(isCompleteOwnProfile(initial), !REQUIRE_HOME_COUNTRY);
  const h = formHarness(initial);
  let tree = h.choose('ja');
  const name = h.find(
    tree,
    (node) => node.type === 'input' && node.props.autoComplete === 'name',
  )[0];
  assert.equal(name.props.value, 'Legacy recipient');
  const submit = () =>
    h
      .find(tree, (node) => node.type === 'form')[0]
      .props.onSubmit({ preventDefault() {} });
  if (REQUIRE_HOME_COUNTRY) {
    assert.match(
      h.find(tree, (node) => node.type === 'DialogDescription')[0].props
        .children,
      /国を選んで/,
    );
    assert.equal(
      h.find(
        tree,
        (node) => node.type === 'button' && node.props.type === 'submit',
      )[0].props.disabled,
      true,
    );
    await submit();
    assert.equal(h.saved.length, 0);
    h.find(tree, (node) => node.type === 'CountrySelect')[0].props.onChange(
      'Japan',
    );
    tree = h.render();
    assert.equal(
      h.find(
        tree,
        (node) => node.type === 'button' && node.props.type === 'submit',
      )[0].props.disabled,
      false,
    );
    await submit();
    assert.deepEqual(h.saved, [
      { name: 'Legacy recipient', homeCountry: 'JP' },
    ]);
  } else {
    assert.equal(
      h.find(tree, (node) => node.type === 'CountrySelect').length,
      0,
    );
    assert.equal(
      h.find(
        tree,
        (node) => node.type === 'button' && node.props.type === 'submit',
      )[0].props.disabled,
      false,
    );
    await submit();
    assert.equal(h.saved[0].name, 'Legacy recipient');
    assert.equal(h.saved[0].homeCountry, undefined);
  }
  assert.equal(h.saved[0].likes, undefined);
  assert.equal(h.saved[0].wish, undefined);
  assert.equal(h.saved[0].bio, undefined);
});

void test('registration accepts a typed name through the same controlled value and preserves the selected country', async () => {
  const h = formHarness({ name: 'Original name', homeCountry: 'JP' });
  let tree = h.choose('ja');
  const nameField = () =>
    h.find(
      tree,
      (node) => node.type === 'input' && node.props.autoComplete === 'name',
    )[0];
  const form = () => h.find(tree, (node) => node.type === 'form')[0];
  const submit = () => form().props.onSubmit({ preventDefault() {} });
  assert.equal(nameField().props.type, 'text');
  assert.equal(nameField().props.maxLength, 60);
  assert.equal(nameField().props.required, true);
  assert.equal(nameField().props.autoComplete, 'name');
  nameField().props.onChange({ target: { value: 'مريم' } });
  tree = h.render();
  assert.equal(nameField().props.value, 'مريم');
  await submit();
  assert.deepEqual(h.saved, [{ name: 'مريم', homeCountry: 'JP' }]);
});

void test('registration requires an explicit autonym language choice before showing any profile fields', () => {
  const labels = {
    en: 'Your name',
    ja: 'あなたの名前',
    es: 'Tu nombre',
    pt: 'Seu nome',
    hi: 'आपका नाम',
  };
  for (const locale of Object.keys(labels)) {
    const h = formHarness(
      { name: 'Seed name', homeCountry: 'MX' },
      { locale: 'ja' },
    );
    let tree = h.render();
    assert.equal(h.find(tree, (node) => node.type === 'form').length, 0);
    assert.equal(
      h.find(tree, (node) => node.type === 'CountrySelect').length,
      0,
    );
    assert.deepEqual(h.choices, []);
    assert.deepEqual(
      h
        .find(tree, (node) => node.type === 'button')
        .map((node) => node.props.children),
      ['English', '日本語', 'Español', 'Português', 'हिन्दी'],
    );
    tree = h.choose(locale);
    assert.deepEqual(h.choices, [locale]);
    assert.equal(
      h.find(tree, (node) => node.type === 'CountrySelect')[0].props.locale,
      locale,
    );
    assert.equal(
      h.find(tree, (node) => node.type === 'input')[0].props.value,
      'Seed name',
    );
    assert.equal(
      h.find(tree, (node) => node.type === 'CountrySelect')[0].props.value,
      'MX',
    );
    assert.ok(
      h
        .find(tree, (node) => node.type === 'span')
        .some((node) => node.props.children === labels[locale]),
    );
    assert.equal(
      h.find(tree, (node) => node.type === 'DialogContent')[0].props.lang,
      locale,
    );
  }
});

void test('changing the registration language preserves edited name, country, and existing optional profile values', async () => {
  const initial = {
    name: 'Seed name',
    homeCountry: 'MX',
    bio: '',
    likes: 'Sea',
    wish: '',
  };
  const h = formHarness(initial);
  let tree = h.choose('es');
  h.find(tree, (node) => node.type === 'input')[0].props.onChange({
    target: { value: 'Typed name' },
  });
  h.find(tree, (node) => node.type === 'CountrySelect')[0].props.onChange(
    'India',
  );
  tree = h.render();
  h.find(
    tree,
    (node) => node.props.className === 'registration-change-language',
  )[0].props.onClick();
  tree = h.choose('hi');
  assert.equal(
    h.find(tree, (node) => node.type === 'input')[0].props.value,
    'Typed name',
  );
  assert.equal(
    h.find(tree, (node) => node.type === 'CountrySelect')[0].props.value,
    'India',
  );
  await h
    .find(tree, (node) => node.type === 'form')[0]
    .props.onSubmit({ preventDefault() {} });
  assert.deepEqual(h.saved, [
    { ...initial, name: 'Typed name', homeCountry: 'IN' },
  ]);
  assert.deepEqual(initial, {
    name: 'Seed name',
    homeCountry: 'MX',
    bio: '',
    likes: 'Sea',
    wish: '',
  });
});

void test('language selection does not allow blank names or invalid countries to submit', async () => {
  const h = formHarness({ name: ' ', homeCountry: 'not a country' });
  let tree = h.choose('en');
  const submit = () =>
    h
      .find(tree, (node) => node.type === 'form')[0]
      .props.onSubmit({ preventDefault() {} });
  const button = () =>
    h.find(
      tree,
      (node) => node.type === 'button' && node.props.type === 'submit',
    )[0];
  assert.equal(button().props.disabled, true);
  await submit();
  h.find(tree, (node) => node.type === 'input')[0].props.onChange({
    target: { value: 'Alex' },
  });
  tree = h.render();
  assert.equal(button().props.disabled, true);
  await submit();
  assert.deepEqual(h.saved, []);
});
