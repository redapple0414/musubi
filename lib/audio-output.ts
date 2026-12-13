import { APIError } from './server-ai';
export function mp3Info(
  bytes: Uint8Array,
): { seconds: number; frames: number; sampleRate: number } | null {
  if (bytes.length < 1024 || bytes.length > 4000000) return null;
  let offset = 0;
  if (bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) {
    if (bytes.length < 10 || bytes[3] < 2 || bytes[3] > 4 || bytes[4] === 255)
      return null;
    const allowedFlags = bytes[3] === 4 ? 240 : bytes[3] === 3 ? 224 : 192;
    if (
      (bytes[5] & ~allowedFlags) !== 0 ||
      [6, 7, 8, 9].some((i) => (bytes[i] & 128) !== 0)
    )
      return null;
    const size =
      (bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9];
    const footer = bytes[3] === 4 && (bytes[5] & 16) !== 0;
    offset = 10 + size + (footer ? 10 : 0);
    if (offset >= bytes.length) return null;
    if (
      footer &&
      (bytes[offset - 10] !== 51 ||
        bytes[offset - 9] !== 68 ||
        bytes[offset - 8] !== 73)
    )
      return null;
  }
  const mpeg1Rates = [
    0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320,
  ];
  const lowerRates = [
    0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160,
  ];
  let frames = 0,
    seconds = 0,
    sampleRate = 0,
    streamVersion = -1;
  while (offset < bytes.length) {
    const left = bytes.length - offset;
    if (
      left === 128 &&
      bytes[offset] === 84 &&
      bytes[offset + 1] === 65 &&
      bytes[offset + 2] === 71
    ) {
      offset = bytes.length;
      break;
    }
    // A small encoder padding suffix is harmless, but never constitutes audio.
    if (left <= 1024 && bytes.subarray(offset).every((v) => v === 0)) {
      offset = bytes.length;
      break;
    }
    if (left < 4 || bytes[offset] !== 255 || (bytes[offset + 1] & 224) !== 224)
      return null;
    const version = (bytes[offset + 1] >> 3) & 3,
      layer = (bytes[offset + 1] >> 1) & 3;
    const rateIndex = (bytes[offset + 2] >> 4) & 15,
      sampleIndex = (bytes[offset + 2] >> 2) & 3;
    if (
      version === 1 ||
      layer !== 1 ||
      rateIndex === 0 ||
      rateIndex === 15 ||
      sampleIndex === 3 ||
      (bytes[offset + 3] & 3) === 2
    )
      return null;
    const hz =
      [44100, 48000, 32000][sampleIndex] /
      (version === 3 ? 1 : version === 2 ? 2 : 4);
    if (frames && (hz !== sampleRate || version !== streamVersion)) return null;
    sampleRate = hz;
    streamVersion = version;
    const bitrate = (version === 3 ? mpeg1Rates : lowerRates)[rateIndex];
    const frameLength =
      Math.floor(((version === 3 ? 144000 : 72000) * bitrate) / hz) +
      ((bytes[offset + 2] >> 1) & 1);
    if (frameLength < 24 || frameLength > left) return null;
    offset += frameLength;
    frames++;
    seconds += (version === 3 ? 1152 : 576) / hz;
  }
  return frames >= 4 && offset === bytes.length
    ? { seconds, frames, sampleRate }
    : null;
}

/** Bounded, deadline-aware media validation before returning paid provider output. */
export async function readMP3(
  response: Response,
  minimumSeconds: number,
  maximumSeconds: number,
  timeoutMs = 180000,
) {
  if (!response.body)
    throw new APIError('The audio could not be completed.', 502, 'generation');
  const reader = response.body.getReader(),
    chunks: Uint8Array[] = [];
  let size = 0,
    timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new APIError(
            'The audio took too long. Please try again.',
            504,
            'timeout',
          ),
        ),
      Math.max(1, timeoutMs),
    );
  });
  try {
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), deadline]);
      if (done) break;
      size += value.length;
      if (size > 4000000)
        throw new APIError(
          'The audio could not be completed.',
          502,
          'generation',
        );
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const info = mp3Info(bytes);
    if (!info || info.seconds < minimumSeconds || info.seconds > maximumSeconds)
      throw new APIError(
        'The audio was incomplete or its duration was unexpected.',
        502,
        'generation',
      );
    return bytes;
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
    reader.releaseLock();
  }
}
