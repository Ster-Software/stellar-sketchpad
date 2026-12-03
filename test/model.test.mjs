import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bounds, cleanElements, contentBounds, elementAt, hits, isEmpty, moved, textBox } from '../shared/elements.js';
import { shapesOf, smoothPath } from '../shared/render.js';
import { parseSketch, toPictureSvg, toSketchSvg } from '../shared/sketchFile.js';
import { colorValue } from '../shared/palette.js';

const PEN = { id: 'p1', type: 'pen', color: 'red', width: 's', points: [[0, 0], [10, 0], [20, 10]] };
const RECT = { id: 'r1', type: 'rect', color: 'blue', width: 'm', x1: 100, y1: 100, x2: 50, y2: 150 };
const TEXT = { id: 't1', type: 'text', color: 'ink', width: 'm', x: 0, y: 200, text: 'Hallo\nwereld' };

test('cleanElements keeps valid elements and repairs or drops the rest', () => {
  const clean = cleanElements([
    PEN, RECT, TEXT,
    { type: 'circle' }, { type: 'line', x1: 0, y1: 0, x2: 'x', y2: 1 }, { type: 'text', x: 0, y: 0, text: '  ' },
    { type: 'arrow', color: 'pink', width: 'xl', x1: 0, y1: 0, x2: 1e9, y2: 0 },
    { id: 'p1', type: 'line', x1: 0, y1: 0, x2: 5, y2: 5 },
    null, 'x',
  ]);
  assert.deepEqual(clean.slice(0, 3), [PEN, RECT, TEXT]);
  assert.equal(clean.length, 4);
  assert.equal(clean[3].type, 'line');
  assert.notEqual(clean[3].id, 'p1');
  const [arrow] = cleanElements([{ type: 'arrow', color: 'pink', width: 'xl', x1: 0, y1: 0, x2: 9, y2: 0 }]);
  assert.deepEqual([arrow.color, arrow.width, typeof arrow.id], ['ink', 'm', 'string']);
  assert.deepEqual(cleanElements('nope'), []);
});

test('bounds, contentBounds, moved, isEmpty', () => {
  assert.deepEqual(bounds(PEN), { x: 0, y: 0, w: 20, h: 10 });
  assert.deepEqual(bounds(RECT), { x: 50, y: 100, w: 50, h: 50 });
  assert.equal(textBox(TEXT).lines.length, 2);
  assert.deepEqual(contentBounds([PEN, RECT]), { x: 0, y: 0, w: 100, h: 150 });
  assert.equal(contentBounds([]), null);
  assert.deepEqual(moved(RECT, 1, 2), { ...RECT, x1: 101, y1: 102, x2: 51, y2: 152 });
  assert.deepEqual(moved(PEN, 1, 1).points[0], [1, 1]);
  assert.equal(PEN.points[0][0], 0, 'not changed in place');
  assert.equal(isEmpty({ type: 'line', x1: 0, y1: 0, x2: 1, y2: 1 }), true);
  assert.equal(isEmpty(RECT), false);
});

test('hits: lines and outlines, not the inside of a shape', () => {
  assert.ok(hits(PEN, [10, 2]));
  assert.ok(!hits(PEN, [10, 30]));
  assert.ok(hits(RECT, [50, 125]));
  assert.ok(!hits(RECT, [75, 125]));
  const ellipse = { type: 'ellipse', x1: 0, y1: 0, x2: 100, y2: 50 };
  assert.ok(hits(ellipse, [100, 25]));
  assert.ok(!hits(ellipse, [50, 25]));
  assert.ok(hits(TEXT, [5, 210]));
  assert.equal(elementAt([PEN, RECT], [50, 125]).id, 'r1');
  assert.equal(elementAt([PEN, RECT], [500, 500]), null);
});

test('render: smooth pen paths, an arrow with a head, text per line', () => {
  assert.equal(smoothPath([[0, 0]]), 'M0 0l0.1 0');
  assert.equal(smoothPath([[0, 0], [10, 0], [20, 10]]), 'M0 0Q10 0 15 5L20 10');
  assert.equal(shapesOf({ type: 'arrow', color: 'ink', width: 'm', x1: 0, y1: 0, x2: 100, y2: 0 }).length, 2);
  const lines = shapesOf(TEXT);
  assert.deepEqual(lines.map((l) => l.text), ['Hallo', 'wereld']);
  assert.equal(lines[0].attrs.fill, 'ink');
});

test('the .sketch.svg file: a real SVG with the elements in it, both ways', () => {
  const svg = toSketchSvg([PEN, RECT, TEXT, { ...TEXT, id: 't2', text: 'a <b> & "c" ]]> d' }]);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-24 -24 /);
  assert.match(svg, /@media \(prefers-color-scheme: dark\)/);
  assert.match(svg, /<path class="s-red" stroke="#e03131" stroke-width="2"/);
  assert.match(svg, /a &lt;b&gt; &amp; &quot;c&quot; ]]&gt; d/);
  assert.deepEqual(parseSketch(svg), [PEN, RECT, TEXT, { ...TEXT, id: 't2', text: 'a <b> & "c" ]]> d' }]);
  assert.deepEqual(parseSketch(''), []);
  assert.deepEqual(parseSketch(toSketchSvg([])), []);
  assert.throws(() => parseSketch('<svg></svg>'), /not-a-sketch/);
});

test('colorValue: ink follows the theme in the panel', () => {
  assert.equal(colorValue('ink', false, { panel: true }), 'var(--foreground)');
  assert.equal(colorValue('red', true), '#ff6b6b');
  assert.equal(colorValue('nope', false), '#1e1e1e');
});

test('toPictureSvg: background white, dots or none; any scale', () => {
  assert.match(toPictureSvg([RECT], { background: 'dots' }).svg, /pattern id="dots"/);
  const clear = toPictureSvg([RECT], { background: 'none', scale: 3 });
  assert.doesNotMatch(clear.svg, /#ffffff/);
  assert.deepEqual([clear.width, clear.height], [294, 294]);
});

test('toPictureSvg: light colours on white, at twice the size', () => {
  const { svg, width, height } = toPictureSvg([RECT]);
  assert.deepEqual([width, height], [196, 196]);
  assert.match(svg, /fill="#ffffff"/);
  assert.match(svg, /stroke="#1971c2"/);
  assert.doesNotMatch(svg, /metadata/);
});

test('the file has paper and dots under the drawing, light and dark', () => {
  const svg = toSketchSvg([RECT]);
  assert.match(svg, /<pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse">/);
  assert.match(svg, /<rect class="f-paper" fill="#ffffff" x="26" y="76" width="98" height="98"\/>/);
  assert.match(svg, /\.f-paper\{fill:#ffffff\}/);
  assert.match(svg, /\.f-paper\{fill:#1a1a1a\}/);
  assert.ok(svg.indexOf('class="f-paper"') < svg.indexOf('class="s-blue"'), 'paper under the drawing');
  assert.deepEqual(parseSketch(svg), [RECT]);
});

test('the eraser cuts a pen stroke where it touches it, and takes a shape as a whole', async () => {
  const { eraseAt, eraseAlong, densify } = await import('../shared/elements.js');
  const stroke = { id: 's', type: 'pen', color: 'ink', width: 'm', points: [[0, 0], [100, 0]] };
  assert.equal(densify(stroke.points, 10).length, 11);
  const cut = eraseAt([stroke, RECT], [50, 0], 8);
  assert.equal(cut.length, 3);
  assert.equal(cut[0].id, 's');
  assert.ok(cut[0].points.every(([x]) => x < 42));
  assert.ok(cut[1].points.every(([x]) => x > 58));
  assert.equal(cut[2], RECT, 'untouched elements stay as they are');
  assert.deepEqual(eraseAt([RECT], [50, 125], 8), []);
  assert.deepEqual(eraseAt([stroke], [50, 50], 8), [stroke]);
  // A quick move across the stroke still cuts it.
  assert.equal(eraseAlong([stroke], [50, -40], [50, 40], 8).length, 2);
  // Erasing the whole stroke leaves nothing.
  assert.deepEqual(eraseAlong([stroke], [0, 0], [100, 0], 8), []);
});

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
const PICTURE_ID = `${'a'.repeat(40)}.png`;
const IMAGE = { id: 'i1', type: 'image', image: PICTURE_ID, x: 10, y: 20, w: 200, h: 100 };

test('pictures: valid in a sketch, taken anywhere inside, moved, resized, left alone by the eraser', async () => {
  const { cleanElements: clean, hits: touch, moved: move, resized, placedImage, eraseAt, imageIds } = await import('../shared/elements.js');
  assert.deepEqual(clean([IMAGE, { ...IMAGE, image: 'x.png' }, { ...IMAGE, w: 2 }]), [IMAGE]);
  assert.ok(touch(IMAGE, [100, 60]));
  assert.ok(!touch(IMAGE, [300, 60]));
  assert.deepEqual(move(IMAGE, 5, 5), { ...IMAGE, x: 15, y: 25 });
  assert.deepEqual(resized(IMAGE, 100), { ...IMAGE, w: 300, h: 150 });
  assert.equal(resized(IMAGE, -1000).h, 8);
  const placed = placedImage(PICTURE_ID, 4000, 2000, [0, 0], 800);
  assert.deepEqual([placed.w, placed.h, placed.x, placed.y], [800, 400, -400, -200]);
  assert.deepEqual(eraseAt([IMAGE], [100, 60], 10), [IMAGE]);
  assert.deepEqual(imageIds([IMAGE, { ...IMAGE, id: 'i2' }, RECT]), [PICTURE_ID]);
});

test('pictures in the file: carried in it, shown in it, read back; a missing one is left out of the picture', async () => {
  const { parseSketchFile } = await import('../shared/sketchFile.js');
  const svg = toSketchSvg([IMAGE, RECT], { [PICTURE_ID]: PIXEL, [`${'b'.repeat(40)}.png`]: PIXEL });
  assert.match(svg, /<image x="10" y="20" width="200" height="100" href="data:image\/png;base64,/);
  const back = parseSketchFile(svg);
  assert.deepEqual(back.elements, [IMAGE, RECT]);
  assert.deepEqual(Object.keys(back.images), [PICTURE_ID], 'only the pictures it uses');
  assert.doesNotMatch(toSketchSvg([IMAGE]), /<image/);
  assert.match(toPictureSvg([IMAGE], { images: { [PICTURE_ID]: PIXEL } }).svg, /<image /);
  assert.deepEqual(parseSketchFile(toSketchSvg([IMAGE], { [PICTURE_ID]: 'data:text/html,x' })).images, {});
});

test('pictures lie under drawings: drawing order, picking and the saved file', async () => {
  const { inDrawOrder } = await import('../shared/elements.js');
  // A line drawn first, then a picture pasted over it: the line still shows on top.
  const line = { id: 'l1', type: 'pen', color: 'red', width: 's', points: [[20, 50], [180, 60]] };
  const later = { ...TEXT, id: 't2' };
  assert.deepEqual(inDrawOrder([line, IMAGE, later]).map((el) => el.id), ['i1', 'l1', 't2']);
  assert.equal(elementAt([line, IMAGE], [100, 55], 4).id, 'l1', 'a click on the line over the picture takes the line');
  assert.equal(elementAt([line, IMAGE], [100, 100], 4).id, 'i1', 'next to the line it takes the picture');
  const svg = toSketchSvg([line, IMAGE], { [PICTURE_ID]: PIXEL });
  assert.ok(svg.indexOf('<image') < svg.indexOf('<path'), 'the picture comes first in the file, so it is drawn underneath');
  const picture = toPictureSvg([line, IMAGE], { images: { [PICTURE_ID]: PIXEL } }).svg;
  assert.ok(picture.indexOf('<image') < picture.indexOf('<path'), 'also in the picture sent to a chat or exported');
});
