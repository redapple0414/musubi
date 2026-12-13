import {
  PRONUNCIATION_MAX_BYTES,
  PRONUNCIATION_MAX_DURATION_MS,
} from './pronunciation-audio';
export type PronunciationAudioBuffer = Pick<
  AudioBuffer,
  'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'
>;
type DecoderContext = {
  decodeAudioData: (bytes: ArrayBuffer) => Promise<AudioBuffer>;
  close?: () => Promise<void>;
};
type DecoderScope = {
  OfflineAudioContext?: new (
    channels: number,
    length: number,
    rate: number,
  ) => DecoderContext;
  webkitOfflineAudioContext?: new (
    channels: number,
    length: number,
    rate: number,
  ) => DecoderContext;
  AudioContext?: new (options?: AudioContextOptions) => DecoderContext;
  webkitAudioContext?: new (options?: AudioContextOptions) => DecoderContext;
};
function cancelled(signal: AbortSignal) {
  if (signal.aborted) throw new Error('cancelled');
}
/** Decode the browser's native recording locally; no playback or second permission prompt. */
export async function decodePronunciationAudio(
  bytes: ArrayBuffer,
  signal: AbortSignal,
  scope: DecoderScope = globalThis,
) {
  cancelled(signal);
  const Offline = scope.OfflineAudioContext || scope.webkitOfflineAudioContext,
    Live = scope.AudioContext || scope.webkitAudioContext;
  if (!Offline && !Live) throw new Error('unsupported');
  const context = Offline
    ? new Offline(1, 1, 16000)
    : new Live!({ sampleRate: 16000 });
  let closed = false;
  const close = () => {
    if (closed || !context.close) return;
    closed = true;
    void context.close().catch(() => {});
  };
  signal.addEventListener('abort', close, { once: true });
  try {
    const audio = await context.decodeAudioData(bytes);
    cancelled(signal);
    return audio;
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}
export async function toPronunciationWav(
  audio: Blob,
  signal: AbortSignal,
  decode: (
    bytes: ArrayBuffer,
    signal: AbortSignal,
  ) => Promise<PronunciationAudioBuffer> = decodePronunciationAudio,
) {
  cancelled(signal);
  if (!audio.size || audio.size > PRONUNCIATION_MAX_BYTES)
    throw new Error('audio');
  const bytes = await audio.arrayBuffer();
  cancelled(signal);
  let decoded: PronunciationAudioBuffer;
  try {
    decoded = await decode(bytes, signal);
  } catch (error) {
    if (signal.aborted) throw new Error('cancelled');
    if (error instanceof Error && error.message === 'unsupported') throw error;
    throw new Error('audio');
  }
  cancelled(signal);
  const { length, sampleRate, numberOfChannels } = decoded;
  const duration = (length / sampleRate) * 1000;
  if (
    !Number.isInteger(length) ||
    length < 1 ||
    sampleRate < 8000 ||
    sampleRate > 192000 ||
    ![1, 2].includes(numberOfChannels) ||
    !Number.isFinite(duration) ||
    duration < 150 ||
    duration > PRONUNCIATION_MAX_DURATION_MS
  )
    throw new Error('audio');
  const frames = Math.floor((length * 16000) / sampleRate),
    result = new ArrayBuffer(44 + frames * 2),
    view = new DataView(result);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, 'RIFF');
  view.setUint32(4, 36 + frames * 2, true);
  write(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, frames * 2, true);
  const channels = Array.from({ length: numberOfChannels }, (_, index) =>
    decoded.getChannelData(index),
  );
  if (channels.some((channel) => channel.length !== length))
    throw new Error('audio');
  for (let i = 0; i < frames; i++) {
    const position = (i * sampleRate) / 16000,
      left = Math.floor(position),
      right = Math.min(length - 1, left + 1),
      fraction = position - left;
    const sample =
      channels.reduce(
        (sum, channel) =>
          sum + channel[left] * (1 - fraction) + channel[right] * fraction,
        0,
      ) / numberOfChannels;
    const clipped = Number.isFinite(sample)
      ? Math.max(-1, Math.min(1, sample))
      : 0;
    view.setInt16(
      44 + i * 2,
      Math.round(clipped * (clipped < 0 ? 32768 : 32767)),
      true,
    );
  }
  cancelled(signal);
  return new Blob([result], { type: 'audio/wav' });
}
