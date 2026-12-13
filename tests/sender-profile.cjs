/* oxlint-disable typescript/no-require-imports -- Server-compatible profile validation contract tests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const compiled = ts.transpileModule(
  fs.readFileSync('lib/sender-profile.ts', 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;
const profileModule = new Module('sender-profile-tests');
const likesModule = new Module('profile-likes-tests');
likesModule._compile(
  ts.transpileModule(fs.readFileSync('lib/profile-likes.ts', 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  'profile-likes.js',
);
profileModule.require = (name) => {
  if (name === './profile-likes') return likesModule.exports;
  throw new Error('Unexpected import ' + name);
};
profileModule._compile(compiled, 'sender-profile.js');
const {
  normalizeSenderProfile,
  prepareProfileAvatar,
  safeSenderProfile,
  isProfileAvatar,
  SenderProfileError,
  MAX_PROFILE_AVATAR_LENGTH,
} = profileModule.exports;

function mutateAvatar(avatar, change) {
  const bytes = Buffer.from(avatar.split(',')[1], 'base64');
  return 'data:image/jpeg;base64,' + change(bytes).toString('base64');
}

void test('ordinary small JPEGs and plain introductions round-trip without altering their image bytes', () => {
  for (const avatar of [avatar128, avatar256]) {
    assert.equal(isProfileAvatar(avatar), true);
    assert.deepEqual(
      normalizeSenderProfile({
        bio: '  Hello!\r\nI like meeting new people.  ',
        avatar,
      }),
      { bio: 'Hello!\nI like meeting new people.', avatar },
    );
  }
});

void test('old gifts and optional profile fields stay compatible with explicitly published likes', () => {
  for (const raw of [
    undefined,
    null,
    {},
    { bio: '  ' },
    { bio: '', avatar: '' },
  ])
    assert.equal(normalizeSenderProfile(raw), undefined);
  assert.deepEqual(normalizeSenderProfile({ bio: 'Hi' }), { bio: 'Hi' });
  assert.deepEqual(normalizeSenderProfile({ likes: ' music ' }), {
    likes: 'music',
  });
  assert.deepEqual(normalizeSenderProfile({ avatar: avatar128 }), {
    avatar: avatar128,
  });
});

void test('arbitrary remote, script, SVG and oversized avatar values cannot become profile images', () => {
  for (const avatar of [
    'https://example.test/avatar.jpg',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'data:image/jpeg;base64,PGh0bWw+PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0PjwvaHRtbD4=',
    avatar128.replace('image/jpeg', 'image/png'),
    'data:image/jpeg;base64,' + 'A'.repeat(MAX_PROFILE_AVATAR_LENGTH),
    123,
    {},
  ]) {
    assert.equal(isProfileAvatar(avatar), false);
    assert.throws(() => normalizeSenderProfile({ avatar }), SenderProfileError);
  }
});

void test('unbounded or non-square JPEG dimensions, appended payloads and truncated images are rejected', () => {
  const bad = [
    mutateAvatar(avatar128, (bytes) =>
      Buffer.concat([bytes, Buffer.from('<script>alert(1)</script>')]),
    ),
    mutateAvatar(avatar128, (bytes) => bytes.subarray(0, -2)),
    mutateAvatar(avatar128, (bytes) => {
      const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
      bytes.writeUInt16BE(16384, frame + 5);
      return bytes;
    }),
    mutateAvatar(avatar128, (bytes) => {
      const frame = bytes.indexOf(Buffer.from([0xff, 0xc0]));
      bytes.writeUInt16BE(129, frame + 7);
      return bytes;
    }),
    avatar128.slice(0, -6) + '%%%%==',
  ];
  for (const avatar of bad) assert.equal(isProfileAvatar(avatar), false);
});

void test('metadata injected into a JPEG is rejected while the canvas-compatible image is accepted', () => {
  const withExif = mutateAvatar(avatar128, (bytes) =>
    Buffer.concat([
      bytes.subarray(0, 2),
      Buffer.from([0xff, 0xe1, 0, 8, 69, 120, 105, 102, 0, 0]),
      bytes.subarray(2),
    ]),
  );
  assert.equal(isProfileAvatar(withExif), false);
  assert.equal(isProfileAvatar(avatar128), true);
});

void test('WebKit canvas ICC, EXIF and comment segments are removed before strict validation and storage', () => {
  for (const marker of [0xe1, 0xe2, 0xed, 0xfe]) {
    const metadata = Buffer.from('ICC_PROFILE\u0000local encoder metadata');
    const segment = Buffer.alloc(4);
    segment[0] = 0xff;
    segment[1] = marker;
    segment.writeUInt16BE(metadata.length + 2, 2);
    const encoded = mutateAvatar(avatar128, (bytes) =>
      Buffer.concat([
        bytes.subarray(0, 2),
        segment,
        metadata,
        bytes.subarray(2),
      ]),
    );
    assert.equal(isProfileAvatar(encoded), false);
    const prepared = prepareProfileAvatar(encoded);
    assert.equal(prepared, avatar128);
    assert.equal(isProfileAvatar(prepared), true);
  }
  assert.equal(prepareProfileAvatar(avatar128), avatar128);
  assert.equal(prepareProfileAvatar(avatar256), avatar256);
  for (const raw of [
    'https://example.test/icon.jpg',
    'data:image/svg+xml,<svg/>',
    'data:image/jpeg;base64,' + 'A'.repeat(100_000),
    mutateAvatar(avatar128, (bytes) =>
      Buffer.concat([bytes, Buffer.from('<script>')]),
    ),
  ])
    assert.equal(prepareProfileAvatar(raw), undefined);
});

void test('strict text validation and lenient migration preserve only valid independent fields', () => {
  for (const raw of [
    'bad',
    [],
    { bio: 12 },
    { bio: 'a'.repeat(301) },
    { bio: 'Hi\u0000there' },
  ])
    assert.throws(() => normalizeSenderProfile(raw), SenderProfileError);
  assert.equal(
    normalizeSenderProfile({ bio: 'a'.repeat(300) }).bio.length,
    300,
  );
  assert.deepEqual(
    safeSenderProfile({ bio: 'Hello', avatar: 'https://example.test/a.png' }),
    { bio: 'Hello' },
  );
  assert.deepEqual(
    safeSenderProfile({ bio: 'x'.repeat(301), avatar: avatar128 }),
    { avatar: avatar128 },
  );
  assert.deepEqual(safeSenderProfile({ likes: 'music' }), { likes: 'music' });
  assert.deepEqual(
    safeSenderProfile({ bio: 'Hello', likes: 'x'.repeat(151) }),
    { bio: 'Hello' },
  );
  assert.throws(
    () => normalizeSenderProfile({ likes: 'x'.repeat(151) }),
    SenderProfileError,
  );
  assert.equal(safeSenderProfile({ bio: {}, avatar: 'bad' }), undefined);
  assert.equal(safeSenderProfile(null), undefined);
});

// Small JPEGs produced by a normal image encoder (baseline and progressive).
const avatar128 =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCACAAIADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDCooorjO0KKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooA//9k=';
const avatar256 =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wgARCAEAAQADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAVAQEBAAAAAAAAAAAAAAAAAAAAA//aAAwDAQACEAMQAAABgEbAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAACg/9oACAEBAAEFAgAf/8QAFBEBAAAAAAAAAAAAAAAAAAAAgP/aAAgBAwEBPwEAf//EABQRAQAAAAAAAAAAAAAAAAAAAID/2gAIAQIBAT8BAH//xAAUEAEAAAAAAAAAAAAAAAAAAACg/9oACAEBAAY/AgAf/8QAFBABAAAAAAAAAAAAAAAAAAAAoP/aAAgBAQABPyEAH//aAAwDAQACAAMAAAAQ9999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999999/8QAFBEBAAAAAAAAAAAAAAAAAAAAgP/aAAgBAwEBPxAAf//EABQRAQAAAAAAAAAAAAAAAAAAAID/2gAIAQIBAT8QAH//xAAUEAEAAAAAAAAAAAAAAAAAAACg/9oACAEBAAE/EAAf/9k=';
