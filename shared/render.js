// How elements are drawn, once for the panel (React) and the .svg file (text): each element as SVG shapes
// `{ tag, attrs, text? }`, with `stroke`/`fill` as a colour key that the caller turns into a value.
import { WIDTHS, TEXT_SIZES } from './palette.js';
import { textBox } from './elements.js';

const round = (n) => Math.round(n * 10) / 10;

/** A smooth path through pen points: quadratic curves through the midpoints, as most drawing apps do. */
export function smoothPath(points) {
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M${round(x)} ${round(y)}l0.1 0`;
  }
  let d = `M${round(points[0][0])} ${round(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += `Q${round(x)} ${round(y)} ${round((x + nx) / 2)} ${round((y + ny) / 2)}`;
  }
  const last = points[points.length - 1];
  return `${d}L${round(last[0])} ${round(last[1])}`;
}

/** The two short lines of an arrow's head at (x2, y2). */
function arrowHead({ x1, y1, x2, y2 }, width) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const size = 10 + width * 2;
  const at = (a) => [x2 - size * Math.cos(angle + a), y2 - size * Math.sin(angle + a)].map(round);
  const [ax, ay] = at(Math.PI / 7);
  const [bx, by] = at(-Math.PI / 7);
  return `M${ax} ${ay}L${round(x2)} ${round(y2)}L${bx} ${by}`;
}

/** The SVG shapes of one element. */
export function shapesOf(el) {
  const width = WIDTHS[el.width] || WIDTHS.m;
  const line = { stroke: el.color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' };
  switch (el.type) {
    case 'pen': return [{ tag: 'path', attrs: { ...line, d: smoothPath(el.points) } }];
    case 'line': return [{ tag: 'line', attrs: { ...line, x1: el.x1, y1: el.y1, x2: el.x2, y2: el.y2 } }];
    case 'arrow': return [
      { tag: 'line', attrs: { ...line, x1: el.x1, y1: el.y1, x2: el.x2, y2: el.y2 } },
      { tag: 'path', attrs: { ...line, d: arrowHead(el, width) } },
    ];
    case 'rect': {
      const x = Math.min(el.x1, el.x2);
      const y = Math.min(el.y1, el.y2);
      return [{ tag: 'rect', attrs: { ...line, x, y, width: Math.abs(el.x2 - el.x1), height: Math.abs(el.y2 - el.y1), rx: 8 } }];
    }
    case 'ellipse': return [{ tag: 'ellipse', attrs: {
      ...line, cx: (el.x1 + el.x2) / 2, cy: (el.y1 + el.y2) / 2, rx: Math.abs(el.x2 - el.x1) / 2, ry: Math.abs(el.y2 - el.y1) / 2,
    } }];
    // The picture's id as href; whoever draws it puts the picture itself there (a data: URL).
    case 'image': return [{ tag: 'image', attrs: { x: el.x, y: el.y, width: el.w, height: el.h, href: el.image, preserveAspectRatio: 'none' } }];
    case 'text': {
      const { size, lines } = textBox(el);
      return lines.map((text, i) => ({
        tag: 'text', text,
        attrs: { fill: el.color, x: el.x, y: el.y + size * (i + 1) * 1.25 - size * 0.3, 'font-size': size || TEXT_SIZES.m, 'font-family': 'system-ui, sans-serif' },
      }));
    }
    default: return [];
  }
}
