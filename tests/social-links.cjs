/* oxlint-disable typescript/no-require-imports -- Pure TypeScript validation contract tests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const compiled = ts.transpileModule(
  fs.readFileSync('lib/social-links.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const socialModule = new Module('social-links-tests');
socialModule._compile(compiled, 'social-links.js');
const {
  normalizeSocialLinks,
  safeSocialLinks,
  socialProfileUrl,
  socialLinkDisplay,
  socialServices,
  SocialLinksError,
} = socialModule.exports;

test('all supported profile types produce canonical HTTPS links', () => {
  const input = [
    [
      'instagram',
      ' @Akari.Flowers ',
      'https://www.instagram.com/akari.flowers/',
    ],
    [
      'tiktok',
      'https://www.tiktok.com/@Akari_12',
      'https://www.tiktok.com/@akari_12',
    ],
    ['x', 'https://twitter.com/Akari_12', 'https://x.com/akari_12'],
    [
      'youtube',
      '@花あかり',
      'https://www.youtube.com/@%E8%8A%B1%E3%81%82%E3%81%8B%E3%82%8A',
    ],
    [
      'threads',
      'https://www.threads.net/@Akari.Flowers',
      'https://www.threads.com/@akari.flowers',
    ],
    ['facebook', 'Akari.Flowers', 'https://www.facebook.com/akari.flowers'],
    [
      'snapchat',
      'https://www.snapchat.com/add/Akari_12',
      'https://www.snapchat.com/add/akari_12',
    ],
    [
      'linkedin',
      'https://www.linkedin.com/in/akari-flowers/',
      'https://www.linkedin.com/in/akari-flowers',
    ],
    ['github', '@Akari-Flowers', 'https://github.com/akari-flowers'],
    [
      'line',
      'https://line.me/ti/p/~sample_invite',
      'https://line.me/ti/p/~sample_invite',
    ],
  ];
  assert.equal(socialServices.length, input.length);
  const normalized = normalizeSocialLinks(
    input.map(([service, username]) => ({ service, username })),
  );
  for (const [index, link] of normalized.entries())
    assert.equal(socialProfileUrl(link), input[index][2]);
  assert.equal(normalized[0].username, 'akari.flowers');
  assert.equal(socialLinkDisplay(normalized[0]), '@akari.flowers');
});

test('official channel, numeric Facebook and LINE invitation URLs retain only the approved profile route', () => {
  for (const [service, username, expected] of [
    [
      'youtube',
      'https://youtube.com/channel/UC0L1uV8pgO4pCAIBNGxxy5w?si=tracking',
      'https://www.youtube.com/channel/UC0L1uV8pgO4pCAIBNGxxy5w',
    ],
    [
      'facebook',
      'https://m.facebook.com/profile.php?id=12345&mibextid=tracking',
      'https://www.facebook.com/profile.php?id=12345',
    ],
    ['line', 'https://lin.ee/Abc_123', 'https://lin.ee/Abc_123'],
    [
      'line',
      'https://line.me/R/ti/p/%40sample',
      'https://line.me/R/ti/p/%40sample',
    ],
  ]) {
    const link = normalizeSocialLinks([{ service, username }])[0];
    assert.equal(socialProfileUrl(link), expected);
  }
});

test('tracking from normal profile sharing is discarded and cannot enter the outbound link', () => {
  const link = normalizeSocialLinks([
    {
      service: 'instagram',
      username: 'https://instagram.com/Akari?igsh=tracking&utm_source=share',
    },
  ])[0];
  assert.equal(link.username, 'akari');
  assert.equal(socialProfileUrl(link), 'https://www.instagram.com/akari/');
});

test('injected schemes, hosts, credentials, redirects, non-profile routes and malformed handles are rejected', () => {
  const invalid = [
    ['instagram', 'javascript:alert(1)'],
    ['instagram', 'data:text/html,test'],
    ['instagram', 'http://instagram.com/akari'],
    ['instagram', 'https://instagram.com.evil.test/akari'],
    ['instagram', 'https://evil.test/akari'],
    ['instagram', 'https://instagram.com@evil.test/akari'],
    ['instagram', 'https://evil:password@instagram.com/akari'],
    ['instagram', 'https://instagram.com:8443/akari'],
    ['instagram', 'https://instagram.com/akari#https://evil.test'],
    ['instagram', 'https://instagram.com/akari?redirect=https://evil.test'],
    ['instagram', 'https://instagram.com/akari?url=https://evil.test'],
    ['instagram', 'https://instagram.com/accounts/login'],
    ['instagram', 'https://instagram.com/p/somepost'],
    ['instagram', 'https://instagram.com/akari%2Fsettings'],
    ['instagram', 'https://instagram.com/akari%00'],
    ['instagram', 'akari flowers'],
    ['instagram', 'akari\u200b'],
    ['instagram', '@@akari'],
    ['instagram', 'https://github.com/akari'],
    ['instagram', 'https://instagram.com\\@evil.test/akari'],
    ['x', 'intent'],
    ['x', 'this_handle_is_far_too_long'],
    ['youtube', 'https://www.youtube.com/watch?v=sample'],
    ['youtube', 'https://youtu.be/sample'],
    ['facebook', 'https://www.facebook.com/l.php?u=https://evil.test'],
    ['facebook', 'https://www.facebook.com/profile.php?id=123&id=456'],
    ['linkedin', 'https://www.linkedin.com/feed/'],
    ['github', 'https://github.com/akari/repository'],
    ['line', '@akari'],
    ['line', 'https://line.me/R/ti/p/akari'],
    ['line', 'https://line.me/ti/p/sample?redirect=evil'],
    ['line', 'https://line.me/R/nv/settings'],
  ];
  for (const [service, username] of invalid) {
    assert.throws(
      () => normalizeSocialLinks([{ service, username }]),
      SocialLinksError,
      username,
    );
    assert.equal(socialProfileUrl({ service, username }), null, username);
  }
});

test('old clients are optional while explicit malformed input and oversized arrays are rejected', () => {
  assert.deepEqual(normalizeSocialLinks(undefined), []);
  assert.deepEqual(normalizeSocialLinks(null), []);
  for (const input of [
    'bad',
    {},
    [{ service: 'other', username: 'akari' }],
    [null],
    [{ service: 'x', username: 123 }],
  ])
    assert.throws(() => normalizeSocialLinks(input), SocialLinksError);
  assert.throws(
    () =>
      normalizeSocialLinks(Array(11).fill({ service: 'x', username: 'akari' })),
    (error) => error.code === 'too-many',
  );
  assert.throws(
    () => normalizeSocialLinks([{ service: 'x', username: 'a'.repeat(513) }]),
    SocialLinksError,
  );
  assert.throws(
    () =>
      normalizeSocialLinks([
        { service: 'x', username: 'akari' },
        { service: 'x', username: '/' },
      ]),
    (error) => error.index === 1,
  );
});

test('legacy rendering filters malformed entries and deduplicates canonical profiles safely', () => {
  const input = [
    { service: 'instagram', username: '@Akari' },
    { service: 'instagram', username: 'https://www.instagram.com/akari/' },
    { service: 'x', username: 'https://evil.test/akari' },
    { service: 'x', username: '@akari' },
    null,
  ];
  assert.deepEqual(safeSocialLinks(input), [
    { service: 'instagram', username: 'akari' },
    { service: 'x', username: 'akari' },
  ]);
  assert.deepEqual(safeSocialLinks('malformed'), []);
  assert.equal(
    safeSocialLinks(Array(100).fill({ service: 'x', username: 'akari' }))
      .length,
    1,
  );
  assert.deepEqual(normalizeSocialLinks(input.slice(0, 2)), [
    { service: 'instagram', username: 'akari' },
  ]);
});
