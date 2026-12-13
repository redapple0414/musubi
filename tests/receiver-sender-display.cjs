/* oxlint-disable typescript/no-require-imports -- SSR rendering checks for optional, sanitized sender metadata. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function compile(file, imports = {}) {
  const source = new Module(file);
  source.require = (name) => {
    if (name.endsWith('.css')) return {};
    return Object.hasOwn(imports, name) ? imports[name] : require(name);
  };
  source._compile(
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
  return source.exports;
}

const profileLibrary = compile('lib/sender-profile.ts', {
  './profile-likes': compile('lib/profile-likes.ts'),
});
const socialLibrary = compile('lib/social-links.ts');
const { SenderProfileCard } = compile('components/sender-profile.tsx', {
  '@/lib/sender-profile': profileLibrary,
});
const { SocialLinks } = compile('components/social-links.tsx', {
  '@/lib/social-links': socialLibrary,
});
const renderProfile = (profile, name = 'Maya') =>
  renderToStaticMarkup(
    React.createElement(SenderProfileCard, { profile, name, locale: 'en' }),
  );
const renderSocials = (links) =>
  renderToStaticMarkup(
    React.createElement(SocialLinks, { links, locale: 'en' }),
  );

void test('legacy gifts without optional metadata do not acquire empty profile cards or social headings', () => {
  for (const value of [
    undefined,
    null,
    {},
    { bio: ' ' },
    { avatar: 'https://example.test/avatar.jpg' },
  ])
    assert.equal(renderProfile(value), '');
  for (const links of [
    undefined,
    [],
    [{ service: 'unknown', username: 'someone' }],
  ])
    assert.equal(renderSocials(links), '');
});

void test('a sender introduction and name render as escaped text without loading arbitrary remote avatars', () => {
  const html = renderProfile(
    {
      bio: 'Hi <script>alert(1)</script>',
      avatar: 'https://example.test/avatar.jpg',
    },
    '<Maya>',
  );
  assert.match(html, /&lt;Maya&gt;/);
  assert.match(html, /Hi &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|<img|https:\/\/example\.test/);
});

void test('sender social profiles open only canonical service URLs in protected new tabs', () => {
  const html = renderSocials([
    { service: 'instagram', username: '@Maya.Flowers' },
  ]);
  assert.match(html, /href="https:\/\/www\.instagram\.com\/maya\.flowers\/"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /rel="noopener noreferrer"/);
  assert.match(html, /Instagram/);
});
