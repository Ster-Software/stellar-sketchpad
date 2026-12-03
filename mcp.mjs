// Tools for agents: the project's sketches (sketchpad_list), a sketch's elements (sketchpad_read), and drawing in one
// (sketchpad_draw), which also shows it in the sketch panel, so the user sees what the agent drew.
import { tools, z } from 'stellar/extension';
import { cleanElements, contentBounds, newId } from './shared/elements.js';
import { createSketch, listSketches, readSketch, readSketchFile, writeSketch } from './lib/project.mjs';
import { messageOf, picturesOf, rootOf, show } from './lib/service.mjs';

const FORMAT = 'Elements are JSON objects. Coordinates are px (x right, y down). Every element has type, color '
  + '(ink | red | orange | green | blue | purple; ink is black or white with the theme) and width (s | m | l: line 2/4/8 px, '
  + 'text 16/24/36 px). pen: points [[x, y], …]. line, arrow (head at x2, y2), rect, ellipse: x1, y1, x2, y2 (two corners). '
  + 'text: x, y (top left), text (\\n for more lines). image (pasted by the user): x, y, w, h and image (its id); keep '
  + 'or move them, but you cannot add new ones.';

const element = z.object({
  id: z.string().optional(),
  type: z.enum(['pen', 'line', 'arrow', 'rect', 'ellipse', 'text']),
  color: z.string().optional(),
  width: z.string().optional(),
  points: z.array(z.array(z.number())).optional(),
  x1: z.number().optional(), y1: z.number().optional(), x2: z.number().optional(), y2: z.number().optional(),
  x: z.number().optional(), y: z.number().optional(),
  text: z.string().optional(),
}).passthrough();

const run = (fn) => async (args, ctx) => {
  try { return await fn(args, ctx); } catch (error) { throw new Error(messageOf(error)); }
};

tools.register('list', {
  title: 'Sketches of the project',
  description: 'Lists the sketches (.sketch.svg files) in the project, newest first.',
  input: z.object({}),
  readOnly: true,
  run: run((args, ctx) => listSketches(rootOf(ctx))),
});

tools.register('read', {
  title: 'Read a sketch',
  description: `The elements of a sketch and the box around them. ${FORMAT}`,
  input: { file: z.string().describe('A .sketch.svg file, relative to the project') },
  readOnly: true,
  run: run(async ({ file }, ctx) => {
    const elements = await readSketch(rootOf(ctx), file);
    return { file, bounds: contentBounds(elements), elements };
  }),
});

tools.register('draw', {
  title: 'Draw in a sketch',
  description: `Adds elements to a sketch (a new one when file is left out), or replaces them all, and shows it in the `
    + `sketch panel. Can also remove elements by id. ${FORMAT} Keep text readable: leave room around it; boxes of about `
    + '160×60 with 24 px text work well for diagrams.',
  input: {
    file: z.string().optional().describe('A .sketch.svg file, relative to the project; leave out for a new sketch'),
    name: z.string().optional().describe('The name of a new sketch'),
    elements: z.array(element).optional(),
    remove: z.array(z.string()).optional().describe('Ids of elements to remove'),
    replace: z.boolean().optional().describe('Replace all elements instead of adding'),
  },
  readOnly: false,
  run: run(async ({ file, name, elements = [], remove = [], replace = false }, ctx) => {
    const root = rootOf(ctx);
    const target = file || await createSketch(root, name || 'sketch');
    const { elements: kept, images: carried } = await readSketchFile(root, target);
    const before = replace ? [] : kept;
    const added = cleanElements(elements);
    const gone = new Set(remove);
    const taken = new Set(before.map((el) => el.id));
    const fresh = added.map((el) => (taken.has(el.id) ? { ...el, id: newId() } : el));
    const next = [...before.filter((el) => !gone.has(el.id)), ...fresh];
    // The pictures stay with the sketch (those it carried, and pasted ones the store has).
    await writeSketch(root, target, next, { ...carried, ...await picturesOf(next) });
    await show(ctx, target).catch(() => {});
    return { file: target, elements: next.length, added: fresh.map((el) => el.id), bounds: contentBounds(next) };
  }),
});
