/* oxlint-disable typescript/no-require-imports -- Offline audio graph fixtures exercise real assembly without a provider or browser. */
const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  ts = require('typescript'),
  Module = require('node:module');
const events = [],
  contexts = [];
let decodedDuration = 27,
  failDecode = false;
class Offline {
  constructor(channels, length, rate) {
    this.channels = channels;
    this.length = length;
    this.sampleRate = rate;
    this.destination = {};
    contexts.push(this);
  }
  async decodeAudioData(data) {
    if (failDecode) throw new Error('decode failed');
    assert.ok(data.byteLength);
    return { duration: decodedDuration };
  }
  createBufferSource() {
    return {
      connect() {},
      start(...args) {
        events.push({ voice: args });
      },
    };
  }
  createGain() {
    return {
      connect() {},
      gain: {
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
    };
  }
  createOscillator() {
    const oscillator = {
      type: 'sine',
      frequency: { value: 0 },
      connect() {},
      start(at) {
        events.push({ pitch: oscillator.frequency.value, at });
      },
      stop(at) {
        events.push({ stop: at });
      },
    };
    return oscillator;
  }
  async startRendering() {
    return {
      numberOfChannels: this.channels,
      length: this.length,
      getChannelData: () =>
        Float32Array.from(
          { length: this.length },
          (_, i) => Math.sin(i / 30) * 0.1,
        ),
    };
  }
}
const previous = global.OfflineAudioContext;
global.OfflineAudioContext = Offline;
const modules = new Map();
function compile(file) {
  if (modules.has(file)) return modules.get(file);
  const unit = new Module(file);
  unit.require = (name) => {
    if (name.endsWith('.json'))
      return JSON.parse(
        fs.readFileSync(path.join(path.dirname(file), name), 'utf8'),
      );
    if (name.startsWith('.'))
      return compile(path.join(path.dirname(file), name) + '.ts');
    return require(name);
  };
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
  modules.set(file, unit.exports);
  return unit.exports;
}
const { assembleCalypsoSong } = compile('lib/calypso-audio.ts'),
  { nameMotif } = compile('lib/carnival-song.ts'),
  { isPCMWavHeader } = compile('lib/wav-audio.ts');
void test('one finished 30-second WAV contains the exact displayed name pitches before the 27-second vocal section', async () => {
  events.length = 0;
  const voice = new Blob(['provider-vocals'], { type: 'audio/mpeg' }),
    blob = await assembleCalypsoSong(voice, '明莉 Alex');
  assert.equal(blob.type, 'audio/wav');
  const data = Buffer.from(await blob.arrayBuffer()),
    view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal((data.length - 44) / (44100 * 2 * 2), 30);
  assert.equal(isPCMWavHeader(data.subarray(0, 44), data.length), true);
  assert.deepEqual(events.find((event) => event.voice).voice, [3, 0, 27]);
  const notes = nameMotif('明莉 Alex'),
    tones = events.filter((event) => event.pitch);
  assert.equal(tones.length, notes.length * 3);
  notes.forEach((note, index) => {
    assert.equal(tones[index * 3].pitch, 440 * 2 ** ((note.midi - 69) / 12));
    assert.equal(tones[index * 3].at, 0.08 + (index * 2.5) / notes.length);
  });
  assert.ok(tones.every((event) => event.at >= 0 && event.at < 3));
  assert.ok(
    events.filter((event) => event.stop).every((event) => event.stop < 3),
  );
  assert.ok(data.subarray(44).some((byte) => byte !== 0));
});
void test('bad decoding or an incomplete vocal recording produces no saved audio substitute', async () => {
  failDecode = true;
  await assert.rejects(
    assembleCalypsoSong(new Blob(['bad']), 'Alex'),
    /^Error: generation$/,
  );
  failDecode = false;
  for (const length of [1, 25, 29, Infinity]) {
    decodedDuration = length;
    await assert.rejects(
      assembleCalypsoSong(new Blob(['bad-duration']), 'Alex'),
      /^Error: generation$/,
    );
  }
  decodedDuration = 27;
});
void test('WAV validation rejects truncated, oversized, mismatched and non-PCM uploads', async () => {
  const data = Buffer.from(
    await (
      await assembleCalypsoSong(new Blob(['voice']), 'Alex')
    ).arrayBuffer(),
  );
  assert.equal(isPCMWavHeader(data.subarray(0, 12), data.length), false);
  assert.equal(isPCMWavHeader(data.subarray(0, 44), data.length - 1), false);
  for (const [offset, value] of [
    [20, 3],
    [22, 4],
    [34, 24],
    [40, 4],
  ]) {
    const bad = Buffer.from(data.subarray(0, 44));
    bad.writeUInt16LE(value, offset);
    assert.equal(isPCMWavHeader(bad, data.length), false, offset);
  }
  assert.equal(isPCMWavHeader(data.subarray(0, 44), 13 * 1024 * 1024), false);
});
process.on('exit', () => {
  if (previous === undefined) delete global.OfflineAudioContext;
  else global.OfflineAudioContext = previous;
});
