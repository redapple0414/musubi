/* oxlint-disable typescript/no-require-imports -- Verify canonical audio and local decode boundaries without microphone or provider access. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  ts = require('typescript'),
  Module = require('node:module'),
  path = require('node:path');
const fixtures = require('./pronunciation-fixtures.cjs'),
  root = path.resolve(__dirname, '..'),
  cache = new Map();
function compile(relative) {
  if (cache.has(relative)) return cache.get(relative);
  const file = path.join(root, relative),
    unit = new Module(file);
  unit.require = (name) =>
    name.startsWith('.')
      ? compile(
          path.relative(root, path.resolve(path.dirname(file), name + '.ts')),
        )
      : require(name);
  unit._compile(
    ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
  cache.set(relative, unit.exports);
  return unit.exports;
}
const { inspectPronunciationAudio, PRONUNCIATION_MAX_BYTES } = compile(
  'lib/pronunciation-audio.ts',
);
const { toPronunciationWav, decodePronunciationAudio } = compile(
  'lib/pronunciation-wav.ts',
);
function decoded(rate = 48000, channels = 2, seconds = 2) {
  const length = Math.round(rate * seconds);
  return {
    length,
    sampleRate: rate,
    numberOfChannels: channels,
    getChannelData: (index) =>
      new Float32Array(length).fill(index === 0 ? 0.75 : 0.25),
  };
}
void test('the server accepts only canonical 16kHz mono PCM and derives duration from its exact bytes', () => {
  const result = inspectPronunciationAudio(fixtures.wav(), 'audio/wav');
  assert.equal(result.durationMs, 2000);
  assert.equal(result.extension, 'wav');
  assert.equal(result.type, 'audio/wav');
  assert.throws(
    () => inspectPronunciationAudio(fixtures.wav(16), 'audio/wav'),
    /audio/,
  );
  for (const [at, size, value] of [
    [24, 4, 8000],
    [28, 4, 1],
    [22, 2, 2],
    [20, 2, 3],
    [34, 2, 32],
    [40, 4, 2],
  ]) {
    const forged = fixtures.wav();
    if (size === 2) forged.writeUInt16LE(value, at);
    else forged.writeUInt32LE(value, at);
    assert.throws(
      () => inspectPronunciationAudio(forged, 'audio/wav'),
      /audio/,
    );
  }
  assert.throws(
    () =>
      inspectPronunciationAudio(
        Buffer.concat([fixtures.wav(), Buffer.alloc(2)]),
        'audio/wav',
      ),
    /audio/,
  );
  assert.throws(
    () =>
      inspectPronunciationAudio(
        new Uint8Array(PRONUNCIATION_MAX_BYTES + 1),
        'audio/wav',
      ),
    /audio/,
  );
});
void test('compressed audio and disguised duration metadata never reach the provider directly', () => {
  for (const [kind, mime] of [
    ['webm', 'audio/webm'],
    ['mp4', 'audio/mp4'],
    ['ogg', 'audio/ogg'],
  ]) {
    assert.throws(
      () => inspectPronunciationAudio(fixtures[kind](), mime),
      /audio/,
    );
    assert.throws(
      () => inspectPronunciationAudio(fixtures[kind](), 'audio/wav'),
      /audio/,
    );
  }
  assert.throws(
    () => inspectPronunciationAudio(fixtures.mp4(2, true), 'audio/wav'),
    /audio/,
  );
  const pcm = fixtures.webm();
  pcm.write('A_PCM ', pcm.indexOf('A_OPUS'));
  assert.throws(() => inspectPronunciationAudio(pcm, 'audio/webm'), /audio/);
});
void test('native Chrome/Safari/Firefox recordings are locally decoded into bounded mono WAV with no playback', async () => {
  for (const [kind, mime] of [
    ['webm', 'audio/webm'],
    ['mp4', 'audio/mp4'],
    ['ogg', 'audio/ogg'],
  ]) {
    const signal = new AbortController().signal,
      input = new Blob([fixtures[kind]()], { type: mime });
    let calls = 0;
    const wav = await toPronunciationWav(
      input,
      signal,
      async (bytes, receivedSignal) => {
        calls++;
        assert.equal(receivedSignal, signal);
        assert.deepEqual(Buffer.from(bytes), fixtures[kind]());
        return decoded();
      },
    );
    assert.equal(calls, 1);
    assert.equal(wav.type, 'audio/wav');
    const bytes = new Uint8Array(await wav.arrayBuffer());
    assert.equal(inspectPronunciationAudio(bytes, wav.type).durationMs, 2000);
    assert.equal(new DataView(bytes.buffer).getInt16(44, true), 16384);
  }
  for (const rate of [8000, 22050, 44100, 48000, 96000, 192000]) {
    const wav = await toPronunciationWav(
      new Blob(['native']),
      new AbortController().signal,
      async () => decoded(rate, 1),
    );
    assert.equal(
      inspectPronunciationAudio(
        new Uint8Array(await wav.arrayBuffer()),
        wav.type,
      ).durationMs,
      2000,
    );
  }
});
void test('decode failure, oversized input and overlong decoded audio preserve typing and produce no upload', async () => {
  const signal = new AbortController().signal;
  await assert.rejects(
    () =>
      toPronunciationWav(new Blob(['native']), signal, async () => {
        throw new Error('decoder failed');
      }),
    /audio/,
  );
  await assert.rejects(
    () =>
      toPronunciationWav(new Blob(['native']), signal, async () =>
        decoded(16000, 1, 16),
      ),
    /audio/,
  );
  await assert.rejects(
    () =>
      toPronunciationWav(new Blob(['native']), signal, async () =>
        decoded(16000, 3),
      ),
    /audio/,
  );
  let decodes = 0;
  await assert.rejects(
    () =>
      toPronunciationWav(
        new Blob([new Uint8Array(PRONUNCIATION_MAX_BYTES + 1)]),
        signal,
        async () => {
          decodes++;
          return decoded();
        },
      ),
    /audio/,
  );
  assert.equal(decodes, 0);
});
void test('cancelling before or during decode discards its result and closes any live AudioContext', async () => {
  const stopped = new AbortController();
  stopped.abort();
  let calls = 0;
  await assert.rejects(
    () =>
      toPronunciationWav(new Blob(['native']), stopped.signal, async () => {
        calls++;
        return decoded();
      }),
    /cancelled/,
  );
  assert.equal(calls, 0);
  let finish;
  const pending = new AbortController();
  const running = toPronunciationWav(
    new Blob(['native']),
    pending.signal,
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  pending.abort();
  finish(decoded());
  await assert.rejects(() => running, /cancelled/);
  let closeCalls = 0,
    complete;
  class Context {
    decodeAudioData() {
      return new Promise((resolve) => {
        complete = resolve;
      });
    }
    async close() {
      closeCalls++;
    }
  }
  const controller = new AbortController(),
    decoding = decodePronunciationAudio(new ArrayBuffer(4), controller.signal, {
      AudioContext: Context,
    });
  controller.abort();
  assert.equal(closeCalls, 1);
  complete(decoded());
  await assert.rejects(() => decoding, /cancelled/);
  assert.equal(closeCalls, 1);
  let failureCloses = 0;
  class Failing {
    async decodeAudioData() {
      throw new Error('decode');
    }
    async close() {
      failureCloses++;
    }
  }
  await assert.rejects(
    () =>
      decodePronunciationAudio(
        new ArrayBuffer(4),
        new AbortController().signal,
        { AudioContext: Failing },
      ),
    /decode/,
  );
  assert.equal(failureCloses, 1);
});
