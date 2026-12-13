/* oxlint-disable typescript/no-require-imports -- Small deterministic container fixtures for upload boundaries; no real recordings. */
function wav(seconds = 2) {
  const rate = 16000,
    data = Buffer.alloc(Math.round(rate * seconds) * 2),
    head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
const u32 = (value) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(value);
  return b;
};
const box = (name, ...data) => {
  const body = Buffer.concat(data);
  return Buffer.concat([u32(body.length + 8), Buffer.from(name), body]);
};
function mp4(seconds = 2, fragmented = false) {
  const tkhd = Buffer.alloc(20);
  tkhd.writeUInt32BE(1, 12);
  const mdhd = Buffer.alloc(24);
  mdhd.writeUInt32BE(48000, 12);
  mdhd.writeUInt32BE(fragmented ? 0 : 48000 * seconds, 16);
  const hdlr = Buffer.alloc(12);
  hdlr.write('soun', 8);
  const track = box(
    'trak',
    box('tkhd', tkhd),
    box('mdia', box('mdhd', mdhd), box('hdlr', hdlr)),
  );
  const trex = Buffer.alloc(24);
  trex.writeUInt32BE(1, 4);
  trex.writeUInt32BE(960, 12);
  const moov = box(
    'moov',
    track,
    ...(fragmented ? [box('mvex', box('trex', trex))] : []),
  );
  const tfhd = Buffer.concat([u32(0), u32(1)]),
    tfdt = Buffer.alloc(8),
    trun = Buffer.concat([u32(0), u32(Math.round(seconds * 50))]);
  return Buffer.concat([
    box('ftyp', Buffer.from('M4A '), u32(0)),
    moov,
    ...(fragmented
      ? [
          box(
            'moof',
            box(
              'traf',
              box('tfhd', tfhd),
              box('tfdt', tfdt),
              box('trun', trun),
            ),
          ),
        ]
      : []),
    box('mdat', Buffer.alloc(20)),
  ]);
}
function webm(seconds = 2) {
  const elem = (id, data) =>
    Buffer.concat([
      Buffer.from(id, 'hex'),
      Buffer.from([0x80 | data.length]),
      data,
    ]);
  const stamp = Buffer.alloc(2);
  stamp.writeInt16BE(Math.round(seconds * 1000) - 20);
  const block = Buffer.concat([
    Buffer.from([0x81]),
    stamp,
    Buffer.from([0x80, 0xf8, 0xff]),
  ]);
  return Buffer.concat([
    elem('1a45dfa3', elem('4282', Buffer.from('webm'))),
    Buffer.from('18538067ff', 'hex'),
    elem(
      '1654ae6b',
      elem(
        'ae',
        Buffer.concat([
          elem('d7', Buffer.from([1])),
          elem('83', Buffer.from([2])),
          elem('86', Buffer.from('A_OPUS')),
        ]),
      ),
    ),
    elem(
      '1f43b675',
      Buffer.concat([elem('e7', Buffer.from([0])), elem('a3', block)]),
    ),
  ]);
}
function ogg(seconds = 2) {
  const page = (body, granule, flags) => {
    const head = Buffer.alloc(28);
    head.write('OggS');
    head[5] = flags;
    head.writeBigUInt64LE(BigInt(granule), 6);
    head.writeUInt32LE(1, 14);
    head[26] = 1;
    head[27] = body.length;
    return Buffer.concat([head, body]);
  };
  const header = Buffer.alloc(19);
  header.write('OpusHead');
  header[8] = 1;
  header[9] = 1;
  header.writeUInt16LE(312, 10);
  header.writeUInt32LE(48000, 12);
  return Buffer.concat([
    page(header, 0, 2),
    page(Buffer.from([0xf8, 0xff, 0xfe]), Math.round(seconds * 48000) + 312, 4),
  ]);
}
module.exports = { wav, mp4, webm, ogg };
