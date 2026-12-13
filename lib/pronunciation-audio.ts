/** A name needs only a short clip; these bounds are shared by browser and server. */
export const PRONUNCIATION_RECORDING_MS = 12_000;
export const PRONUNCIATION_MAX_DURATION_MS = 15_000;
export const PRONUNCIATION_MAX_BYTES = 2 * 1024 * 1024;
export const pronunciationMimeTypes = [
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/webm',
  'audio/wav',
] as const;
export function pronunciationAudioType(raw: string) {
  const type = raw.split(';')[0].trim().toLowerCase();
  return [
    'audio/webm',
    'audio/mp4',
    'audio/ogg',
    'audio/wav',
    'audio/x-wav',
  ].includes(type)
    ? type
    : undefined;
}
/** Only canonical mono 16kHz/16-bit PCM leaves the browser. Byte count determines duration. */
export function inspectPronunciationAudio(bytes: Uint8Array, mime: string) {
  const ascii = (at: number, length: number) =>
    String.fromCharCode(...bytes.subarray(at, at + length));
  if (
    mime !== 'audio/wav' ||
    bytes.length < 44 ||
    bytes.length > PRONUNCIATION_MAX_BYTES
  )
    throw new Error('audio');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    size = bytes.length - 44;
  if (
    ascii(0, 4) !== 'RIFF' ||
    ascii(8, 8) !== 'WAVEfmt ' ||
    ascii(36, 4) !== 'data' ||
    view.getUint32(4, true) !== bytes.length - 8 ||
    view.getUint32(16, true) !== 16 ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 1 ||
    view.getUint32(24, true) !== 16000 ||
    view.getUint32(28, true) !== 32000 ||
    view.getUint16(32, true) !== 2 ||
    view.getUint16(34, true) !== 16 ||
    view.getUint32(40, true) !== size ||
    size % 2 !== 0
  )
    throw new Error('audio');
  const durationMs = (size / 32000) * 1000;
  if (durationMs < 150 || durationMs > PRONUNCIATION_MAX_DURATION_MS)
    throw new Error('audio');
  return { durationMs, type: 'audio/wav', extension: 'wav' };
}
