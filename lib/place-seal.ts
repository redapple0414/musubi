// Keep grapheme clusters intact, including Hindi vowel marks and emoji.
export function wrapSealText(
  text: string,
  width: number,
  measure: (value: string) => number,
): string[] {
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const lines: string[] = [];
  let line = '';
  for (const { segment } of segments.segment(text)) {
    if (line && measure(line + segment) > width) {
      lines.push(line);
      line = '';
    }
    line += segment;
  }
  if (line) lines.push(line);
  return lines;
}

// Burn the exact entered place name into the PNG so display, save and share agree.
// A white footer keeps the seal clear of the generated brush strokes.
export async function addPlaceSeal(
  artwork: Blob,
  place: string,
): Promise<Blob> {
  const url = URL.createObjectURL(artwork);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    await document.fonts.ready;
    const canvas = document.createElement('canvas');
    const width = picture.naturalWidth;
    const artHeight = picture.naturalHeight;
    const count = Array.from(
      new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(place),
    ).length;
    const size = Math.round(
      width * (count > 40 ? 0.36 : count > 12 ? 0.26 : 0.18),
    );
    const margin = Math.round(width * 0.045);
    canvas.width = width;
    canvas.height = artHeight + size + margin * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Cannot prepare the gift image.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(picture, 0, 0);
    const x = width - size - margin;
    const y = artHeight + margin;
    ctx.strokeStyle = '#a93427';
    ctx.lineWidth = Math.max(3, width * 0.004);
    ctx.strokeRect(x, y, size, size);
    ctx.lineWidth = Math.max(1, width * 0.0015);
    ctx.strokeRect(x + 7, y + 7, size - 14, size - 14);
    ctx.fillStyle = '#a93427';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const content = size * 0.78;
    let fontSize = Math.floor(size * 0.37);
    let lines: string[];
    do {
      ctx.font = `600 ${fontSize}px "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif Devanagari", serif`;
      lines = wrapSealText(place, content, (s) => ctx.measureText(s).width);
      if (lines.length * fontSize * 1.25 <= content || fontSize <= 8) break;
      fontSize -= 1;
    } while (fontSize > 0);
    const lineHeight = fontSize * 1.25;
    lines.forEach((line, i) =>
      ctx.fillText(
        line,
        x + size / 2,
        y + size / 2 + (i - (lines.length - 1) / 2) * lineHeight,
      ),
    );
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error('Cannot save the gift image.')),
        'image/png',
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
