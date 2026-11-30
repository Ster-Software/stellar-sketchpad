// Where the canvas looks: `{ x, y, zoom }`, the sketch point at the top left and the scale. Plain functions, each
// returning a new camera.
import { contentBounds } from '../../shared/elements.js';

export const MIN_ZOOM = 0.02;
export const MAX_ZOOM = 30;
export const START = { x: -40, y: -40, zoom: 1 };
const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** The sketch point under screen point (sx, sy), relative to the canvas. */
export const toSketch = (camera, sx, sy) => [camera.x + sx / camera.zoom, camera.y + sy / camera.zoom];

/** Zoomed to `zoom`, keeping the sketch point under (sx, sy) where it is. */
export function zoomAt(camera, zoom, sx, sy) {
  const next = clampZoom(zoom);
  const [px, py] = toSketch(camera, sx, sy);
  return { x: px - sx / next, y: py - sy / next, zoom: next };
}

export const panBy = (camera, dx, dy) => ({ ...camera, x: camera.x - dx / camera.zoom, y: camera.y - dy / camera.zoom });

/** Everything in view, at most 100 %, with room around it; the start view for an empty sketch. */
export function fit(elements, width, height, padding = 48) {
  const box = contentBounds(elements);
  if (!box || !width || !height) return START;
  const zoom = clampZoom(Math.min(1, (width - padding * 2) / Math.max(box.w, 1), (height - padding * 2) / Math.max(box.h, 1)));
  return { x: box.x + box.w / 2 - width / zoom / 2, y: box.y + box.h / 2 - height / zoom / 2, zoom };
}
