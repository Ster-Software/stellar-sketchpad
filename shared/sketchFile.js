// A sketch as a .sketch.svg file: a real SVG (it shows in any viewer, GitHub included, light or dark) with the
// elements as JSON in its <metadata>, so Sketchpad can edit it again. Like Excalidraw's .excalidraw.svg.
import { COLORS, DOTS, GRID, PAPER } from './palette.js';
import { IMAGE_ID, cleanElements, contentBounds, imageIds, inDrawOrder } from './elements.js';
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

const IMAGE_DATA = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
export const MAX_IMAGE_CHARS = 15 * 1024 * 1024;

/** Whether `data` is a picture as a data: URL that a sketch can carry. */
export const isImageData = (data) => typeof data === 'string' && data.length <= MAX_IMAGE_CHARS && IMAGE_DATA.test(data);

/** Only the pictures `elements` use, and only valid ones: `{ id: data URL }`. */
function usedImages(elements, images = {}) {
  return Object.fromEntries(imageIds(elements).filter((id) => isImageData(images[id])).map((id) => [id, images[id]]));
}

/** An element's shapes with a picture's href filled in; none for a picture that is missing. */
const withPictures = (el, images) => (el.type === 'image'
  ? (images[el.image] ? shapesOf(el).map((s) => ({ ...s, attrs: { ...s.attrs, href: images[el.image] } })) : [])
  : shapesOf(el));

/** The file's text for `elements`, its view box around them with some room. */
export function toSketchSvg(elements, images = {}) {
  const clean = cleanElements(elements);
  const pictures = usedImages(clean, images);
  const box = contentBounds(clean) || EMPTY;
  const view = [box.x - PADDING, box.y - PADDING, box.w + PADDING * 2, box.h + PADDING * 2].map((n) => Math.round(n));
  const data = JSON.stringify({ format: FORMAT, version: VERSION, elements: clean, ...(Object.keys(pictures).length ? { images: pictures } : {}) });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(' ')}" width="${view[2]}" height="${view[3]}">`,
    `<metadata data-format="${FORMAT}">${cdata(data)}</metadata>`,
    style(),
    paper(view),
    ...inDrawOrder(clean).flatMap((el) => withPictures(el, pictures).map((shape) => shapeXml(shape))),
    '</svg>',
    '',
  ].join('\n');
}

export const BACKGROUNDS = ['white', 'dots', 'none'];

/**
 * The sketch as a picture (for a chat, an export): light colours, no metadata. `scale`: times its size (a sharp PNG);
 * `background`: 'white', 'dots' (the paper of the panel) or 'none' (see-through). → `{ svg, width, height }`.
 */
export function toPictureSvg(elements, { scale = 2, background = 'white', images = {} } = {}) {
  const clean = cleanElements(elements);
  const pictures = usedImages(clean, images);
  const box = contentBounds(clean) || EMPTY;
  const view = [box.x - PADDING, box.y - PADDING, box.w + PADDING * 2, box.h + PADDING * 2].map((n) => Math.round(n));
  const [width, height] = [Math.round(view[2] * scale), Math.round(view[3] * scale)];
  const colors = Object.fromEntries(COLORS.map((c) => [c.key, c.light]));
  const shapes = inDrawOrder(clean).flatMap((el) => withPictures(el, pictures).map(({ tag, attrs, text }) => shapeXml({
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
  return parseSketchFile(text).elements;
}

/** A .sketch.svg's elements and the pictures it carries (`{ id: data URL }`, valid ones only). */
export function parseSketchFile(text) {
  if (!String(text || '').trim()) return { elements: [], images: {} };
  const match = METADATA.exec(text);
  if (!match) throw new Error('not-a-sketch');
  const data = JSON.parse(match[1].replace(/]]]]><!\[CDATA\[>/g, ']]>'));
  if (data?.format !== FORMAT) throw new Error('not-a-sketch');
  const elements = cleanElements(data.elements);
  const given = data.images && typeof data.images === 'object' ? data.images : {};
  const images = Object.fromEntries(Object.entries(given).filter(([id, url]) => IMAGE_ID.test(id) && isImageData(url)));
  return { elements, images: usedImages(elements, images) };
}
