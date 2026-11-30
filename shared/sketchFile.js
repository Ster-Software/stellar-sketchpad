// A sketch as a .sketch.svg file: a real SVG (it shows in any viewer, GitHub included, light or dark) with the
// elements as JSON in its <metadata>, so Sketchpad can edit it again. Like Excalidraw's .excalidraw.svg.
import { COLORS, DOTS, GRID, PAPER } from './palette.js';
import { cleanElements, contentBounds } from './elements.js';
import { shapesOf } from './render.js';

export const EXTENSION = '.sketch.svg';
const FORMAT = 'stellar-sketch';
const VERSION = 1;
const PADDING = 24;
const EMPTY = { x: 0, y: 0, w: 400, h: 300 };
const METADATA = /<metadata[^>]*data-format="stellar-sketch"[^>]*>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/metadata>/;

const escapeXml = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cdata = (text) => `<![CDATA[${String(text).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;

/**
 * Every colour as a class for its stroke (s-…) and fill (f-…), light first and dark in the dark scheme. Shapes also
 * carry the light colour as an attribute, so a viewer without CSS still shows the colours.
 */
const PAINTS = () => [...COLORS, { key: 'paper', ...PAPER }, { key: 'dots', ...DOTS }];
const lightOf = (key) => PAINTS().find((c) => c.key === key)?.light || COLORS[0].light;
const style = () => {
  const rule = (mode) => PAINTS().map((c) => `.s-${c.key}{stroke:${c[mode]}}.f-${c.key}{fill:${c[mode]}}`).join('');
  return `<style>${rule('light')}@media (prefers-color-scheme: dark){${rule('dark')}}</style>`;
};

function shapeXml({ tag, attrs, text }, byClass = true) {
  const paint = (k, v) => (k === 'stroke' || k === 'fill') && v !== 'none';
  const classes = byClass ? Object.entries(attrs).filter(([k, v]) => paint(k, v)).map(([k, v]) => `${k === 'stroke' ? 's' : 'f'}-${v}`) : [];
  const all = {
    ...(classes.length ? { class: classes.join(' ') } : {}),
    ...Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, paint(k, v) && byClass ? lightOf(v) : v])),
  };
  const attributes = Object.entries(all).map(([k, v]) => `${k}="${escapeXml(v)}"`).join(' ');
  return text === undefined ? `<${tag} ${attributes}/>` : `<${tag} ${attributes}>${escapeXml(text)}</${tag}>`;
}

/** Paper and dots under the drawing, as in the panel, so the file reads the same in any viewer. */
function paper([x, y, w, h]) {
  return [
    `<defs><pattern id="dots" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse">`
      + `<circle class="f-dots" fill="${DOTS.light}" cx="${GRID / 2}" cy="${GRID / 2}" r="1.2"/></pattern></defs>`,
    `<rect class="f-paper" fill="${PAPER.light}" x="${x}" y="${y}" width="${w}" height="${h}"/>`,
    `<rect fill="url(#dots)" x="${x}" y="${y}" width="${w}" height="${h}"/>`,
  ].join('\n');
}

/** The file's text for `elements`, its view box around them with some room. */
export function toSketchSvg(elements) {
  const clean = cleanElements(elements);
  const box = contentBounds(clean) || EMPTY;
  const view = [box.x - PADDING, box.y - PADDING, box.w + PADDING * 2, box.h + PADDING * 2].map((n) => Math.round(n));
  const data = JSON.stringify({ format: FORMAT, version: VERSION, elements: clean });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" width="${view[2]}" height="${view[3]}">`,
    `<metadata data-format="${FORMAT}">${cdata(data)}</metadata>`,
    style(),
    paper(view),
    ...clean.flatMap((el) => shapesOf(el).map((shape) => shapeXml(shape))),
    '</svg>',
    '',
  ].join('\n');
}

export const BACKGROUNDS = ['white', 'dots', 'none'];

/**
 * The sketch as a picture (for a chat, an export): light colours, no metadata. `scale`: times its size (a sharp PNG);
 * `background`: 'white', 'dots' (the paper of the panel) or 'none' (see-through). → `{ svg, width, height }`.
 */
export function toPictureSvg(elements, { scale = 2, background = 'white' } = {}) {
  const clean = cleanElements(elements);
  const box = contentBounds(clean) || EMPTY;
  const view = [box.x - PADDING, box.y - PADDING, box.w + PADDING * 2, box.h + PADDING * 2].map((n) => Math.round(n));
  const [width, height] = [Math.round(view[2] * scale), Math.round(view[3] * scale)];
  const colors = Object.fromEntries(COLORS.map((c) => [c.key, c.light]));
  const shapes = clean.flatMap((el) => shapesOf(el).map(({ tag, attrs, text }) => shapeXml({
    tag, text,
    attrs: Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, (k === 'stroke' || k === 'fill') && v !== 'none' ? colors[v] : v])),
  }, false)));
  const [x, y, w, h] = view;
  const under = {
    white: [`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAPER.light}"/>`],
    dots: [
      `<defs><pattern id="dots" width="${GRID}" height="${GRID}" patternUnits="userSpaceOnUse">`
        + `<circle fill="${DOTS.light}" cx="${GRID / 2}" cy="${GRID / 2}" r="1.2"/></pattern></defs>`,
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAPER.light}"/>`,
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#dots)"/>`,
    ],
    none: [],
  }[background] || [];
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" width="${width}" height="${height}">`,
    ...under,
    ...shapes,
    '</svg>',
  ].join('\n');
  return { svg, width, height };
}

/** The elements of a .sketch.svg's text; [] for an empty or new file. Throws for a file that isn't a sketch. */
export function parseSketch(text) {
  if (!String(text || '').trim()) return [];
  const match = METADATA.exec(text);
  if (!match) throw new Error('not-a-sketch');
  const data = JSON.parse(match[1].replace(/]]]]><!\[CDATA\[>/g, ']]>'));
  if (data?.format !== FORMAT) throw new Error('not-a-sketch');
  return cleanElements(data.elements);
}
