/* oxlint-disable typescript/no-require-imports -- Render the actual read-only profile and safe social links without browser or network access. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const unit = new Module(file);
  unit.require = (name) => {
    if (name.endsWith('.css')) return {};
    if (!name.startsWith('.') && !name.startsWith('@/')) return require(name);
    const target = name.startsWith('@/')
      ? path.join(root, name.slice(2))
      : path.resolve(path.dirname(file), name);
    const filename = [target, target + '.tsx', target + '.ts'].find((value) =>
      fs.existsSync(value),
    );
    if (!filename) throw new Error('Missing test module: ' + name);
    return load(filename);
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
const Profile = load(
  path.join(root, 'components/encounter-person-profile.tsx'),
).default;
function render(person, locale = 'ja', options = {}) {
  return renderToStaticMarkup(
    React.createElement(Profile, {
      person,
      locale,
      portrait: React.createElement(
        'span',
        { className: 'encounter-avatar' },
        'A',
      ),
      ...options,
    }),
  );
}

void test('all provided public profile fields are readable and valid SNS profiles are directly linked', () => {
  const html = render({
    name: 'Alex <script>',
    country: 'GB-SCT',
    bio: 'Hello & welcome\nI love meeting people.',
    likes: 'Music & books',
    wish: 'Keep learning',
    socials: [
      { service: 'instagram', username: 'alex.music' },
      { service: 'line', username: 'https://lin.ee/abc123' },
      { service: 'x', username: 'javascript:alert(1)' },
      { service: 'unknown', username: 'https://unsafe.test/' },
    ],
    notes: 'PRIVATE_NOTE',
    place: 'PRIVATE_RECORD_PLACE',
    owner: 'PRIVATE_OWNER',
    connection_id: 'PRIVATE_CONNECTION',
    photo: 'PRIVATE_PHOTO_KEY',
  });
  for (const text of [
    'Alex &lt;script&gt;',
    'スコットランド',
    'src="/flags/gb-sct.svg"',
    'Hello &amp; welcome',
    'Music &amp; books',
    'Keep learning',
    '好きなもの',
    '願い',
    'SNS',
    'href="https://www.instagram.com/alex.music/"',
    'href="https://lin.ee/abc123"',
    'rel="noopener noreferrer"',
  ])
    assert.ok(html.includes(text), text);
  assert.doesNotMatch(
    html,
    /PRIVATE_|javascript:|unsafe\.test|<input|<textarea|<form/,
  );
});

void test('legacy names/countries/likes remain visible without adding empty rows or a blank SNS heading', () => {
  const html = render({
    name: 'Legacy friend',
    country: 'Trinidad & Tobago',
    likes: 'Steelpan',
    bio: '   ',
    wish: '',
    socials: [{ service: 'unknown', username: 'broken' }],
  });
  assert.match(html, /Legacy friend/);
  assert.match(html, /Trinidad &amp; Tobago/);
  assert.match(html, /Steelpan/);
  assert.match(html, /src="\/flags\/tt.svg"/);
  assert.doesNotMatch(html, /encounter-profile-bio|<dt>願い|social-profiles/);
  const minimal = render({ name: 'Ren', country: '', likes: '' });
  assert.match(minimal, /Ren/);
  assert.doesNotMatch(minimal, /<dl|<dd|social-profiles|undefined/);
  const unknownCountry = render({
    name: 'Ren',
    country: 'A place not in the country picker',
    likes: '',
  });
  assert.match(unknownCountry, /A place not in the country picker/);
  assert.doesNotMatch(unknownCountry, /country-flag-image/);
});

void test('compact list profiles retain every supplied field, and their name button opens the existing record action', () => {
  let opened = 0;
  const person = {
    name: 'A long friend name that must remain readable',
    country: 'MX',
    bio: 'A complete introduction without losing its last words.',
    likes: 'Dancing and books',
    wish: 'Make new friends',
    socials: [{ service: 'instagram', username: 'friend' }],
  };
  const props = {
    person,
    portrait: null,
    locale: 'en',
    compact: true,
    onNameClick: () => {
      opened++;
    },
  };
  const element = Profile(props);
  const walk = (node) => {
    if (!React.isValidElement(node)) return;
    if (node.type === 'button') return node;
    for (const child of React.Children.toArray(node.props.children)) {
      const found = walk(child);
      if (found) return found;
    }
  };
  const button = walk(element);
  assert.equal(button.props.type, 'button');
  button.props.onClick();
  assert.equal(opened, 1);
  const html = render(person, 'en', {
    compact: true,
    onNameClick: props.onNameClick,
  });
  assert.match(html, /encounter-profile-compact/);
  for (const text of [
    person.name,
    person.bio,
    person.likes,
    person.wish,
    '/flags/mx.svg',
    'https://www.instagram.com/friend/',
  ])
    assert.ok(html.includes(text), text);
});

void test('profile labels support every display locale without translating the peer’s entered text', () => {
  const labels = {
    ja: ['好きなもの', '願い', 'SNS'],
    en: ['Likes', 'Wish', 'Social profiles'],
    es: ['Gustos', 'Deseo', 'Redes sociales'],
    pt: ['Gostos', 'Desejo', 'Redes sociais'],
    hi: ['पसंद', 'कामना', 'सोशल प्रोफ़ाइल'],
  };
  for (const [locale, expected] of Object.entries(labels)) {
    const html = render(
      {
        name: 'Alex',
        country: 'JP',
        likes: '元の好きなもの',
        wish: 'Original wish',
        socials: [{ service: 'github', username: 'alex' }],
      },
      locale,
    );
    for (const text of [...expected, '元の好きなもの', 'Original wish'])
      assert.ok(html.includes(text), `${locale}: ${text}`);
  }
});
