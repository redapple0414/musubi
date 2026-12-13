export type MapCamera = { x: number; y: number; zoom: number };
export type MapGeometry = {
  width: number;
  height: number;
  worldWidth: number;
  worldHeight: number;
};
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

/** Equivalent longitudes share a bounded camera offset, even after many turns. */
export function wrapMapX(value: number, worldSpan: number) {
  if (!Number.isFinite(value) || !Number.isFinite(worldSpan) || worldSpan <= 0)
    return 0;
  const offset =
    (((value + worldSpan / 2) % worldSpan) + worldSpan) % worldSpan;
  return offset - worldSpan / 2;
}

export function constrainMapCamera(
  next: MapCamera,
  geometry: MapGeometry,
): MapCamera {
  const zoom = clamp(Number.isFinite(next.zoom) ? next.zoom : 1, 1, 5);
  const maxY = Math.max(0, (geometry.worldHeight * zoom - geometry.height) / 2);
  return {
    zoom,
    x: wrapMapX(next.x, geometry.worldWidth * zoom),
    y: clamp(Number.isFinite(next.y) ? next.y : 0, -maxY, maxY),
  };
}

/** Render each person's marker once, on the repeated world nearest the viewport center. */
export function mapCopyForPoint(
  horizontalFraction: number,
  cameraX: number,
  worldSpan: number,
) {
  if (!Number.isFinite(worldSpan) || worldSpan <= 0) return 0;
  const copy = -Math.floor(horizontalFraction + cameraX / worldSpan);
  return copy === 0 ? 0 : copy;
}
