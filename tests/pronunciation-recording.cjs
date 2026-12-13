/* oxlint-disable typescript/no-require-imports -- Deterministic browser-recorder lifecycle tests; no microphone or provider access. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  vm = require('node:vm');
const root = path.resolve(__dirname, '..');
function clock() {
  let now = 0,
    id = 0;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) {
      timers.set(++id, { fn, at: now + ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    tick(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...timers]
          .filter(([, v]) => v.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
    pending: () => timers.size,
  };
}
function compile(file, globals = {}, cache = new Map()) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const source = ts.transpileModule(
    fs.readFileSync(path.join(root, file), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  vm.runInNewContext(
    source,
    {
      exports,
      require: (name) =>
        compile(path.join(path.dirname(file), name + '.ts'), globals, cache),
      Blob,
      AbortController,
      Date,
      Error,
      Uint8Array,
      DataView,
      Number,
      Math,
      Map,
      Infinity,
      ...globals,
    },
    { filename: file },
  );
  cache.set(file, exports);
  return exports;
}
const flush = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function harness(config = {}) {
  const timers = clock(),
    statuses = [],
    errors = [],
    texts = [],
    calls = [],
    recorders = [];
  let trackStops = 0;
  const stream = {
    getTracks: () => [
      {
        stop() {
          trackStops++;
        },
      },
    ],
  };
  class Recorder {
    static isTypeSupported(type) {
      return type === 'audio/webm;codecs=opus';
    }
    constructor(stream, options) {
      this.stream = stream;
      this.options = options;
      this.mimeType = 'audio/webm;codecs=opus';
      this.state = 'inactive';
      recorders.push(this);
    }
    start() {
      this.state = 'recording';
      if (config.startError) throw config.startError;
    }
    stop() {
      this.state = 'inactive';
      if (config.stallStop) return;
      this.ondataavailable?.({
        data: config.clip ?? new Blob(['short-name'], { type: 'audio/webm' }),
      });
      this.onstop?.();
    }
  }
  const { createPronunciationRecording } = compile(
    'lib/pronunciation-recording.ts',
    {
      setTimeout: (...args) => timers.setTimeout(...args),
      clearTimeout: (id) => timers.clearTimeout(id),
    },
  );
  const controller = createPronunciationRecording({
    language: 'ar-SA',
    maxLength: config.maxLength,
    getStream: config.getStream || (() => Promise.resolve(stream)),
    recorderConstructor: config.unsupported ? null : Recorder,
    now: () => timers.now(),
    onStatus: (v) => statuses.push(v),
    onError: (v) => errors.push(v),
    onText: (v) => texts.push(v),
    transcribe: async (...args) => {
      calls.push(args);
      return config.transcribe ? config.transcribe(...args) : 'ليلى';
    },
  });
  return {
    controller,
    timers,
    statuses,
    errors,
    texts,
    calls,
    recorders,
    stream,
    trackStops: () => trackStops,
  };
}
void test('a short name is recorded in its selected language and only final text reaches the editable field', async () => {
  const h = harness();
  assert.equal(h.controller.start(), true);
  assert.equal(h.controller.start(), false);
  await flush();
  assert.equal(h.recorders[0].options.mimeType, 'audio/webm;codecs=opus');
  assert.equal(h.statuses.at(-1), 'listening');
  h.timers.tick(2000);
  h.controller.stop();
  await flush();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0].type, 'audio/webm');
  assert.equal(h.calls[0][1], 'ar-SA');
  assert.equal(h.calls[0][2], 2000);
  assert.deepEqual(h.texts, ['ليلى']);
  assert.deepEqual(h.errors, []);
  assert.equal(h.statuses.at(-1), 'idle');
  assert.ok(h.trackStops() > 0);
  assert.equal(h.timers.pending(), 0);
});
void test('the recorder automatically stops at twelve seconds and a stalled stop is cleaned up', async () => {
  const h = harness();
  h.controller.start();
  await flush();
  h.timers.tick(12000);
  await flush();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][2], 12000);
  assert.equal(h.timers.pending(), 0);
  const stuck = harness({ stallStop: true });
  stuck.controller.start();
  await flush();
  stuck.timers.tick(12000);
  stuck.timers.tick(5000);
  await flush();
  assert.deepEqual(stuck.errors, ['timeout']);
  assert.ok(stuck.trackStops() > 0);
  assert.equal(stuck.calls.length, 0);
  assert.equal(stuck.timers.pending(), 0);
});
void test('typing, navigation or disposal cancels pending permission and stops any stream that arrives later', async () => {
  let allow;
  const h = harness({
    getStream: () =>
      new Promise((resolve) => {
        allow = resolve;
      }),
  });
  h.controller.start();
  h.controller.abort();
  allow(h.stream);
  await flush();
  assert.equal(h.recorders.length, 0);
  assert.ok(h.trackStops() > 0);
  assert.equal(h.calls.length, 0);
  assert.deepEqual(h.texts, []);
  assert.equal(h.timers.pending(), 0);
  let grant;
  const closed = harness({
    getStream: () =>
      new Promise((resolve) => {
        grant = resolve;
      }),
  });
  closed.controller.start();
  closed.controller.dispose();
  const statuses = closed.statuses.length;
  grant(closed.stream);
  await flush();
  assert.equal(closed.statuses.length, statuses);
  assert.equal(closed.recorders.length, 0);
  assert.ok(closed.trackStops() > 0);
});
void test('an aborted transcription cannot overwrite later typing and its request is cancelled', async () => {
  let resolve;
  const h = harness({
    transcribe: () =>
      new Promise((done) => {
        resolve = done;
      }),
  });
  h.controller.start();
  await flush();
  h.timers.tick(1000);
  h.controller.stop();
  await flush();
  assert.equal(h.calls.length, 1);
  h.controller.abort();
  assert.equal(h.calls[0][3].aborted, true);
  resolve('late name');
  await flush();
  assert.deepEqual(h.texts, []);
  assert.deepEqual(h.errors, []);
  assert.equal(h.timers.pending(), 0);
});
void test('permissions, unsupported browsers, empty recordings and oversized clips fail without a provider request', async () => {
  const denied = Object.assign(new Error('blocked'), {
      name: 'NotAllowedError',
    }),
    h = harness({
      getStream: async () => {
        throw denied;
      },
    });
  h.controller.start();
  await flush();
  assert.deepEqual(h.errors, ['not-allowed']);
  assert.equal(h.calls.length, 0);
  const unsupported = harness({ unsupported: true });
  assert.equal(unsupported.controller.start(), false);
  assert.deepEqual(unsupported.errors, ['unsupported']);
  const empty = harness({ clip: new Blob([]) });
  empty.controller.start();
  await flush();
  empty.timers.tick(1000);
  empty.controller.stop();
  await flush();
  assert.deepEqual(empty.errors, ['no-speech']);
  assert.equal(empty.calls.length, 0);
  const big = harness({
    clip: new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]),
  });
  big.controller.start();
  await flush();
  big.timers.tick(1000);
  big.controller.stop();
  await flush();
  assert.deepEqual(big.errors, ['too-long']);
  assert.equal(big.calls.length, 0);
  assert.equal(big.timers.pending(), 0);
});
void test('name-length, network failure and response timeout preserve the typed value and release all resources', async () => {
  for (const [transcribe, expected] of [
    [async () => 'x'.repeat(81), 'too-long'],
    [async () => '', 'no-speech'],
    [
      async () => {
        throw new Error('offline');
      },
      'network',
    ],
  ]) {
    const h = harness({ transcribe });
    h.controller.start();
    await flush();
    h.timers.tick(1000);
    h.controller.stop();
    await flush();
    assert.deepEqual(h.errors, [expected]);
    assert.deepEqual(h.texts, []);
    assert.equal(h.timers.pending(), 0);
    assert.ok(h.trackStops() > 0);
  }
  const h = harness({ transcribe: () => new Promise(() => {}) });
  h.controller.start();
  await flush();
  h.timers.tick(1000);
  h.controller.stop();
  await flush();
  h.timers.tick(30000);
  assert.deepEqual(h.errors, ['timeout']);
  assert.equal(h.calls[0][3].aborted, true);
  assert.equal(h.timers.pending(), 0);
});
void test('spoken-language choice remains unset until selected and unsupported display languages fall back to English', () => {
  const {
    speechLanguages,
    normalizeSpokenLanguage,
    displayLocaleForSpokenLanguage,
  } = compile('lib/spoken-language.ts');
  assert.equal(speechLanguages.length, 19);
  assert.equal(normalizeSpokenLanguage(undefined), undefined);
  assert.equal(displayLocaleForSpokenLanguage(undefined), undefined);
  assert.equal(normalizeSpokenLanguage('xx-XX'), undefined);
  for (const [code] of speechLanguages) {
    assert.equal(normalizeSpokenLanguage(code), code);
    assert.equal(
      displayLocaleForSpokenLanguage(code),
      ['ja', 'en', 'es', 'pt', 'hi'].includes(code.slice(0, 2))
        ? code.slice(0, 2)
        : 'en',
    );
  }
});

void test('rate limits, unavailable services and timeouts remain distinct from network and silence errors', async () => {
  for (const [code, expected] of [
    ['limit', 'limit'],
    ['missing', 'unavailable'],
    ['connection', 'unavailable'],
    ['timeout', 'timeout'],
    ['cancelled', null],
  ]) {
    const h = harness({
      transcribe: async () => {
        throw new Error(code);
      },
    });
    h.controller.start();
    await flush();
    h.timers.tick(1000);
    h.controller.stop();
    await flush();
    assert.deepEqual(h.errors, expected ? [expected] : []);
    assert.deepEqual(h.texts, []);
    assert.equal(h.timers.pending(), 0);
  }
});
void test('the actual upload callback rejects owner changes or cancellation before sending any recording', async () => {
  const file = path.join(root, 'components/pronunciation-field.tsx'),
    text = fs.readFileSync(file, 'utf8'),
    tree = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
  let callback, copy, errorText;
  function visit(node) {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(tree) === 'transcribe' &&
      ts.isArrowFunction(node.initializer)
    )
      callback = node.initializer.getText(tree);
    if (ts.isVariableDeclaration(node) && node.initializer) {
      if (node.name.getText(tree) === 'copy')
        copy = node.initializer.getText(tree);
      if (node.name.getText(tree) === 'errorText')
        errorText = node.initializer.getText(tree);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.ok(callback && copy && errorText);
  let identity = 'original',
    calls = 0,
    release;
  const exports = {};
  vm.runInNewContext(
    ts.transpileModule(
      'exports.upload=' +
        callback +
        ';exports.copy=' +
        copy +
        ';exports.message=(error,t)=>(' +
        errorText +
        ');',
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
        },
      },
    ).outputText,
    {
      exports,
      owner: 'original',
      collectionKey: () => identity,
      collectionFetch: async () => {
        calls++;
        return new Promise((resolve) => {
          release = resolve;
        });
      },
      FormData,
      toPronunciationWav: async (audio) => audio,
      Blob,
      Error,
    },
  );
  const audio = new Blob(['voice'], { type: 'audio/webm' }),
    signal = new AbortController();
  identity = 'another';
  await assert.rejects(
    () => exports.upload(audio, 'en-US', 1000, signal.signal),
    /cancelled/,
  );
  assert.equal(calls, 0);
  identity = 'original';
  signal.abort();
  await assert.rejects(
    () => exports.upload(audio, 'en-US', 1000, signal.signal),
    /cancelled/,
  );
  assert.equal(calls, 0);
  const next = new AbortController();
  const pending = exports.upload(audio, 'en-US', 1000, next.signal);
  await flush();
  assert.equal(calls, 1);
  identity = 'another';
  release(Response.json({ text: 'late' }));
  await assert.rejects(() => pending, /cancelled/);
  for (const t of Object.values(exports.copy))
    for (const code of ['limit', 'unavailable', 'timeout']) {
      assert.equal(exports.message(code, t), t[code]);
      assert.notEqual(exports.message(code, t), t.network);
      assert.notEqual(exports.message(code, t), t.noSpeech);
    }
});

void test('generic name dictation rejects more than sixty characters without truncating or replacing existing text; pronunciation and optional surnames keep eighty', async () => {
  for (const [maxLength, text, accepted] of [
    [60, 'n'.repeat(60), true],
    [60, 'n'.repeat(61), false],
    [80, 'n'.repeat(80), true],
    [undefined, 'n'.repeat(80), true],
  ]) {
    const h = harness({ maxLength, transcribe: async () => text });
    h.controller.start();
    await flush();
    h.timers.tick(1000);
    h.controller.stop();
    await flush();
    assert.deepEqual(h.texts, accepted ? [text] : []);
    assert.deepEqual(h.errors, accepted ? [] : ['too-long']);
    assert.equal(h.timers.pending(), 0);
    assert.ok(h.trackStops() > 0);
  }
});
