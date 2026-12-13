import { sett, type Input } from './gifts';
function repeatWidth(input: Input, size: number) {
  return input.scottishConnection?.weave === 'personal-v2' ? size * 2.4 : 400;
}
export function renderTartan(canvas: HTMLCanvasElement, input: Input) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const threads = sett(input).flatMap((s) =>
    Array.from({ length: s.count }, () => s.color),
  );
  const size = threads.length;
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  const ctx = tile.getContext('2d')!;
  const pixels = ctx.createImageData(size, size);
  const rgb = threads.map((color) =>
    [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16)),
  );
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const color = (x - y + size) % 4 < 2 ? rgb[x] : rgb[y];
      const offset = (y * size + x) * 4;
      pixels.data.set([...color, 255], offset);
    }
  ctx.putImageData(pixels, 0, 0);
  canvas.width = 1200;
  canvas.height = 1600;
  context.imageSmoothingEnabled = false;
  const width = repeatWidth(input, size),
    scale = 1200 / width;
  context.scale(scale, scale);
  context.fillStyle = context.createPattern(tile, 'repeat')!;
  context.fillRect(0, 0, width, (width * 4) / 3);
  context.resetTransform();
}
export function tartanSVG(input: Input) {
  const bands = sett(input);
  const size = bands.reduce((sum, band) => sum + band.count, 0),
    width = repeatWidth(input, size),
    height = (width * 4) / 3;
  let horizontal = '',
    vertical = '',
    offset = 0,
    twill = '';
  // Bands plus a 4x4 twill mask preserve the weave without millions of SVG cells.
  for (const band of bands) {
    horizontal += `<rect x="0" y="${offset}" width="${size}" height="${band.count}" fill="${band.color}"/>`;
    vertical += `<rect x="${offset}" y="0" width="${band.count}" height="${size}" fill="${band.color}"/>`;
    offset += band.count;
  }
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      if ((x - y + size + 4) % 4 < 2)
        twill += `<rect x="${x}" y="${y}" width="1" height="1" fill="white"/>`;
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 ${width} ${height}"><defs><pattern id="twill" width="4" height="4" patternUnits="userSpaceOnUse">${twill}</pattern><mask id="warp" x="0" y="0" width="${size}" height="${size}" maskUnits="userSpaceOnUse"><rect width="${size}" height="${size}" fill="url(#twill)"/></mask><pattern id="sett" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${horizontal}<g mask="url(#warp)">${vertical}</g></pattern></defs><rect width="${width}" height="${height}" fill="url(#sett)"/></svg>`;
}
