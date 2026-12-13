/* oxlint-disable typescript/no-require-imports -- Receipt ordering is tested with isolated profile storage. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
function harness({ cached = null, remote = null, saved = cached } = {}) {
  const calls = [];
  const record = new Module('recipient-profile-preflight-tests');
  record.require = (name) => {
    if (name === './profile-client')
      return {
        cachedProfile: () => cached,
        readRemoteProfile: async () => {
          calls.push('read');
          return remote;
        },
        saveRemoteProfile: async (profile, options) => {
          calls.push({ profile, options });
          return saved;
        },
      };
    if (name === './recipient-onboarding')
      return {
        isRegistrationComplete: (profile) =>
          !!profile?.name?.trim() && !!profile?.homeCountry,
      };
    throw new Error('Unexpected import: ' + name);
  };
  record._compile(
    ts.transpileModule(
      fs.readFileSync('lib/recipient-profile-preflight.ts', 'utf8'),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      },
    ).outputText,
    'recipient-profile-preflight.js',
  );
  return { ...record.exports, calls };
}
void test('a new visitor or blank cached name reaches gift seeding without a profile read or write', () => {
  for (const cached of [null, { name: '' }, { name: ' ' }]) {
    const h = harness({ cached });
    assert.equal(h.prepareRecipientProfile(), undefined);
    assert.deepEqual(h.calls, []);
  }
});
void test('a complete legacy profile is migrated conditionally before a receipt can create anything', async () => {
  const cached = {
    name: 'My existing name',
    homeCountry: 'MX',
    bio: 'My introduction',
  };
  const h = harness({ cached });
  await h.prepareRecipientProfile();
  assert.deepEqual(h.calls, [
    'read',
    { profile: cached, options: { onlyIfMissing: true } },
  ]);
});
void test('an existing server profile is never overwritten by the cached one', async () => {
  const h = harness({
    cached: { name: 'Old cached name', homeCountry: 'JP' },
    remote: { name: 'My updated name', homeCountry: 'MX' },
  });
  await h.prepareRecipientProfile();
  assert.deepEqual(h.calls, ['read']);
});
void test('an incomplete existing profile requires registration with its original name before any receipt', async () => {
  const cached = { name: 'Keep my name' };
  const h = harness({ cached });
  await assert.rejects(
    h.prepareRecipientProfile(),
    (error) =>
      error instanceof h.ProfileRegistrationRequired &&
      error.profile.name === 'Keep my name',
  );
  assert.deepEqual(h.calls, ['read']);
});
void test('a conditional migration race keeps the server profile and asks for its missing fields', async () => {
  const cached = { name: 'Local name', homeCountry: 'JP' };
  const canonical = { name: 'Canonical name' };
  const h = harness({ cached, saved: canonical });
  await assert.rejects(
    h.prepareRecipientProfile(),
    (error) =>
      error instanceof h.ProfileRegistrationRequired &&
      error.profile.name === 'Canonical name',
  );
  assert.equal(h.calls.length, 2);
});
