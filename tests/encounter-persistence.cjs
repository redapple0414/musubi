/* oxlint-disable typescript/no-require-imports -- Execute the actual persistence helper without React or external requests. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const file = 'components/keepsake-ui.tsx';
const source = ts.createSourceFile(
  file,
  fs.readFileSync(file, 'utf8'),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);
const helper = source.statements.find(
  (node) =>
    ts.isFunctionDeclaration(node) && node.name?.text === 'persistEncounter',
);
assert.ok(helper, 'The real persistence function must be exercised.');
const code = ts.transpileModule(helper.getText(source), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const input = {
  name: 'Jamie',
  recipientCountry: 'IN',
  meetingPlace: 'AFS',
  likes: 'Music',
  wish: 'New friends',
};

function harness(options = {}) {
  const state = { identity: 'account-A', calls: [] };
  const sandbox = {
    exports: {},
    Error,
    FormData,
    collectionKey: () => state.identity,
    checked: async (response) => response,
    collectionFetch: async (url, init) => {
      state.calls.push({ url, init, identity: state.identity });
      await options.onFetch?.(state);
      return {
        json: async () => {
          await options.onJSON?.(state);
          return { id: 'contact-A' };
        },
      };
    },
  };
  vm.runInNewContext(code, sandbox, { filename: file + ':persistEncounter' });
  return { state, persist: sandbox.exports.persistEncounter };
}

void test('encounter persistence preserves the current collection, fields and existing id', async () => {
  const h = harness();
  assert.equal(await h.persist(input, null, 'existing-contact'), 'contact-A');
  const { url, init, identity } = h.state.calls[0];
  assert.equal(identity, 'account-A');
  assert.equal(url, '/api/encounters');
  assert.equal(init.method, 'POST');
  assert.deepEqual(Object.fromEntries(init.body), {
    name: 'Jamie',
    country: 'IN',
    place: 'AFS',
    likes: 'Music',
    wish: 'New friends',
    id: 'existing-contact',
    removePhoto: 'true',
  });
});

for (const stage of ['onFetch', 'onJSON']) {
  void test(
    'encounter persistence rejects an old identity after ' +
      stage +
      ' instead of returning its contact to the new collection',
    async () => {
      const h = harness({
        [stage]: async (state) => {
          await Promise.resolve();
          state.identity = 'account-B';
        },
      });
      await assert.rejects(h.persist(input, null), /Collection changed/);
      assert.equal(h.state.calls.length, 1);
      assert.equal(h.state.calls[0].identity, 'account-A');
    },
  );
}
