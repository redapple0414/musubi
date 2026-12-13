import { normalizeDarumaPupil, type DarumaPupil } from './daruma';

export function fitDarumaPupil(
  pupil: DarumaPupil,
  aspect: number,
): DarumaPupil {
  if (!Number.isFinite(aspect) || aspect <= 0 || 2 * pupil.r * aspect >= 0.998)
    throw new Error('aspect');
  const edge = pupil.r + 0.001;
  const verticalEdge = pupil.r * aspect + 0.001;
  return normalizeDarumaPupil({
    ...pupil,
    x: Math.max(edge, Math.min(1 - edge, pupil.x)),
    y: Math.max(verticalEdge, Math.min(1 - verticalEdge, pupil.y)),
  });
}

// Paint onto a copy at the original dimensions so PNG downloads and sharing
// preserve the same completed work shown in the editor.
export async function fillDarumaEye(src: string, pupil: DarumaPupil) {
  const point = normalizeDarumaPupil(pupil);
  const response = await fetch(src);
  if (!response.ok) throw new Error('image');
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const verticalRadius = (point.r * bitmap.width) / bitmap.height;
    if (point.y - verticalRadius < 0 || point.y + verticalRadius > 1)
      throw new Error('pupil');
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');
    context.drawImage(bitmap, 0, 0);
    context.fillStyle = '#15110d';
    context.beginPath();
    context.arc(
      point.x * bitmap.width,
      point.y * bitmap.height,
      point.r * bitmap.width,
      0,
      Math.PI * 2,
    );
    context.fill();
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('png'))),
        'image/png',
      ),
    );
  } finally {
    bitmap.close();
  }
}
