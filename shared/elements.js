// A sketch is a list of elements, each plain data:
//   { id, type: 'pen', color, width, points: [[x, y], …] }
//   { id, type: 'line' | 'arrow' | 'rect' | 'ellipse', color, width, x1, y1, x2, y2 }
//   { id, type: 'text', color, width, x, y, text }
//   { id, type: 'image', image, x, y, w, h }   image: the picture's id (its content hash and type, see IMAGE_ID)
// Coordinates are in sketch units (1 = 1 px at 100 %). Everything here returns new objects; nothing is changed in place.
import { COLOR_KEYS, DEFAULT_COLOR, DEFAULT_WIDTH, TEXT_SIZES, WIDTH_KEYS } from './palette.js';

export const TYPES = ['pen', 'line', 'arrow', 'rect', 'ellipse', 'text', 'image'];
/** A picture's id: the SHA-1 of its bytes and its type. */
export const IMAGE_ID = /^[a-f0-9]{40}\.(png|jpg|webp|gif)$/;
const MIN_IMAGE = 8;
const TWO_POINTS = new Set(['line', 'arrow', 'rect', 'ellipse']);
const MAX_ELEMENTS = 5000;
const MAX_POINTS = 5000;
const MAX_TEXT = 2000;
const LIMIT = 1e6;

export const newId = () => Math.random().toString(36).slice(2, 10);

const num = (v) => (Number.isFinite(Number(v)) && Math.abs(Number(v)) <= LIMIT ? Math.round(Number(v) * 10) / 10 : null);

/**
 * One element from outside (a file, an agent) as a valid element, or null. Unknown colours and widths get the
 * defaults; a missing id gets a new one.
 */
export function cleanElement(raw) {
  if (!raw || typeof raw !== 'object' || !TYPES.includes(raw.type)) return null;
  const base = {
    id: typeof raw.id === 'string' && /^[\w-]{1,40}$/.test(raw.id) ? raw.id : newId(),
    type: raw.type,
    color: COLOR_KEYS.includes(raw.color) ? raw.color : DEFAULT_COLOR,
    width: WIDTH_KEYS.includes(raw.width) ? raw.width : DEFAULT_WIDTH,
  };
  if (raw.type === 'pen') {
    const points = (Array.isArray(raw.points) ? raw.points : []).slice(0, MAX_POINTS)
      .map((p) => (Array.isArray(p) ? [num(p[0]), num(p[1])] : [null, null])).filter(([x, y]) => x !== null && y !== null);
    return points.length ? { ...base, points } : null;
  }
  if (TWO_POINTS.has(raw.type)) {
    const [x1, y1, x2, y2] = [raw.x1, raw.y1, raw.x2, raw.y2].map(num);
    return [x1, y1, x2, y2].includes(null) ? null : { ...base, x1, y1, x2, y2 };
  }
  const [x, y] = [num(raw.x), num(raw.y)];
  if (raw.type === 'image') {
    const [w, h] = [num(raw.w), num(raw.h)];
    if (typeof raw.image !== 'string' || !IMAGE_ID.test(raw.image) || x === null || y === null || !(w >= MIN_IMAGE) || !(h >= MIN_IMAGE)) return null;
    return { id: base.id, type: 'image', image: raw.image, x, y, w, h };
  }
  const text = String(raw.text ?? '').slice(0, MAX_TEXT);
  return x === null || y === null || !text.trim() ? null : { ...base, x, y, text };
}

/** A list from outside as valid elements, each id once. */
export function cleanElements(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).slice(0, MAX_ELEMENTS).map(cleanElement).filter(Boolean)
    .map((el) => { const id = seen.has(el.id) ? newId() : el.id; seen.add(id); return { ...el, id }; });
}

/** The size of a text element: its lines and the box they take. */
export function textBox(el) {
  const size = TEXT_SIZES[el.width] || TEXT_SIZES.m;
  const lines = String(el.text).split('\n');
  const longest = Math.max(...lines.map((l) => l.length), 1);
  return { size, lines, w: longest * size * 0.56, h: lines.length * size * 1.25 };
}

/** `{ x, y, w, h }` around an element. */
export function bounds(el) {
  if (el.type === 'pen') {
    const xs = el.points.map((p) => p[0]);
    const ys = el.points.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  if (el.type === 'text') {
    const { w, h } = textBox(el);
    return { x: el.x, y: el.y, w, h };
  }
  if (el.type === 'image') return { x: el.x, y: el.y, w: el.w, h: el.h };
  return { x: Math.min(el.x1, el.x2), y: Math.min(el.y1, el.y2), w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
}

/** The box around all elements, or null for none. */
export function contentBounds(elements) {
  if (!elements.length) return null;
  const boxes = elements.map(bounds);
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}

function distanceToSegment([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const near = (point, points, tolerance) => points.length === 1
  ? Math.hypot(point[0] - points[0][0], point[1] - points[0][1]) <= tolerance
  : points.slice(1).some((p, i) => distanceToSegment(point, points[i], p) <= tolerance);

/** Whether `point` touches the element (its line, not the inside of a shape), within `tolerance` units. */
export function hits(el, point, tolerance = 6) {
  if (el.type === 'pen') return near(point, el.points, tolerance);
  if (el.type === 'line' || el.type === 'arrow') return near(point, [[el.x1, el.y1], [el.x2, el.y2]], tolerance);
  const b = bounds(el);
  // Text and pictures are taken by anywhere inside them.
  if (el.type === 'text' || el.type === 'image') return point[0] >= b.x - tolerance && point[0] <= b.x + b.w + tolerance && point[1] >= b.y - tolerance && point[1] <= b.y + b.h + tolerance;
  if (el.type === 'rect') {
    const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]];
    return near(point, corners, tolerance);
  }
  // Ellipse: how far the point is from its outline, in units, roughly.
  const rx = b.w / 2;
  const ry = b.h / 2;
  if (!rx || !ry) return near(point, [[b.x, b.y], [b.x + b.w, b.y + b.h]], tolerance);
  const cx = b.x + rx;
  const cy = b.y + ry;
  const r = Math.hypot((point[0] - cx) / rx, (point[1] - cy) / ry);
  return Math.abs(r - 1) * Math.min(rx, ry) <= tolerance;
}

/** The topmost element under `point`, or null. */
/** The order elements are drawn in: pictures at the back, then lines, shapes and text in the order they were made, so
 * what is drawn over a picture stays visible, also when the picture is pasted or moved later. */
export const inDrawOrder = (elements) => [
  ...elements.filter((el) => el.type === 'image'),
  ...elements.filter((el) => el.type !== 'image'),
];

/** The topmost element at `point` as drawn (see inDrawOrder), or null. */
export function elementAt(elements, point, tolerance) {
  const drawn = inDrawOrder(elements);
  for (let i = drawn.length - 1; i >= 0; i -= 1) if (hits(drawn[i], point, tolerance)) return drawn[i];
  return null;
}

/** The element moved by dx, dy. */
export function moved(el, dx, dy) {
  if (el.type === 'pen') return { ...el, points: el.points.map(([x, y]) => [x + dx, y + dy]) };
  if (el.type === 'text' || el.type === 'image') return { ...el, x: el.x + dx, y: el.y + dy };
  return { ...el, x1: el.x1 + dx, y1: el.y1 + dy, x2: el.x2 + dx, y2: el.y2 + dy };
}

/** Whether the element is too small to keep (a click without dragging). */
export function isEmpty(el) {
  if (el.type === 'text') return !el.text.trim();
  if (el.type === 'pen' || el.type === 'image') return false;
  return Math.hypot(el.x2 - el.x1, el.y2 - el.y1) < 2;
}

/** Pen points with at most `gap` units between two neighbours (extra points on the straight line between them). */
export function densify(points, gap) {
  if (points.length < 2 || gap <= 0) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length; i += 1) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / gap);
    for (let s = 1; s <= steps; s += 1) out.push([ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps]);
  }
  return out;
}

/**
 * The elements after the eraser touched `point` with `radius`: a pen stroke loses only its points under the eraser
 * and falls apart into the pieces around them (the first keeps its id); a shape or text it touches goes as a whole.
 * Pictures stay (you draw over them; Delete takes one away).
 */
export function eraseAt(elements, point, radius) {
  return elements.flatMap((el) => {
    if (el.type === 'image' || !hits(el, point, radius)) return [el];
    if (el.type !== 'pen') return [];
    const pieces = [];
    let run = [];
    for (const p of densify(el.points, radius / 2)) {
      if (Math.hypot(p[0] - point[0], p[1] - point[1]) <= radius) {
        if (run.length > 1) pieces.push(run);
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) pieces.push(run);
    return pieces.map((points, i) => ({ ...el, id: i === 0 ? el.id : newId(), points }));
  });
}

/** The eraser drawn from `from` to `to`: erased at steps of half its radius, so a quick move misses nothing. */
export function eraseAlong(elements, from, to, radius) {
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (radius / 2)));
  let next = elements;
  for (let s = 0; s <= steps; s += 1) {
    next = eraseAt(next, [from[0] + ((to[0] - from[0]) * s) / steps, from[1] + ((to[1] - from[1]) * s) / steps], radius);
  }
  return next;
}

/** A picture resized from its bottom-right corner by dx, keeping its proportions; at least MIN_IMAGE wide and high. */
export function resized(el, dx) {
  const ratio = el.h / el.w;
  const w = Math.max(MIN_IMAGE, MIN_IMAGE / ratio, el.w + dx);
  return { ...el, w, h: w * ratio };
}

/** A pasted picture of `width`×`height` px, centred on `center`, at most `max` units on its longest side. */
export function placedImage(image, width, height, center, max) {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  const [w, h] = [width * scale, height * scale];
  return { id: newId(), type: 'image', image, x: center[0] - w / 2, y: center[1] - h / 2, w, h };
}

/** The ids of the pictures in `elements`, each once. */
export const imageIds = (elements) => [...new Set(elements.filter((el) => el.type === 'image').map((el) => el.image))];
