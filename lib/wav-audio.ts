/** Accept the bounded canonical PCM format emitted by our local audio renderer. */
export function isPCMWavHeader(header: Uint8Array, fileSize: number): boolean {
  if (header.length < 44 || fileSize < 46 || fileSize > 12 * 1024 * 1024)
    return false;
  const view = new DataView(
    header.buffer,
    header.byteOffset,
    header.byteLength,
  );
  const word = (offset: number, value: string) =>
    Array.from(value).every(
      (letter, index) => header[offset + index] === letter.charCodeAt(0),
    );
  if (
    !word(0, 'RIFF') ||
    !word(8, 'WAVE') ||
    !word(12, 'fmt ') ||
    !word(36, 'data') ||
    view.getUint32(4, true) !== fileSize - 8 ||
    view.getUint32(16, true) !== 16 ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(34, true) !== 16
  )
    return false;
  const channels = view.getUint16(22, true),
    rate = view.getUint32(24, true),
    align = view.getUint16(32, true),
    data = view.getUint32(40, true);
  return (
    (channels === 1 || channels === 2) &&
    rate >= 8000 &&
    rate <= 96000 &&
    align === channels * 2 &&
    view.getUint32(28, true) === rate * align &&
    data === fileSize - 44 &&
    data % align === 0 &&
    data > 0 &&
    data / rate / align <= 60
  );
}
