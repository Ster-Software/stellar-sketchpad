// What the sidebar, the sketch panel, the commands and the MCP tools share: the project's sketches, which one the
// panel of a window shows, and sending a sketch to a chat as a PNG (the panel draws it; it is kept in the extension's
// own folder, outside the project).
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chats, dialogs, i18n, notify, panels, sidebar } from 'stellar/extension';
import { EXTENSION } from '../shared/sketchFile.js';
import { cleanElements, imageIds } from '../shared/elements.js';
import { SketchError, createSketch, deleteSketch, inside, listSketches, nameOf, readSketchFile, renameSketch, slug, writeSketch } from './project.mjs';
import { createImageStore } from './images.mjs';

export const PANEL = 'sketch';
const MAX_PNG_BYTES = 20 * 1024 * 1024;
const pending = new Map(); // window → the file its panel opens next
let storagePath = null;

let images = null;

export const setStorage = (dir) => { storagePath = dir; images = createImageStore(path.join(dir, 'images')); };

/** The pictures `elements` use, from the store. */
export const picturesOf = (elements) => images.get(imageIds(elements));

/** A sketch's elements; the pictures it carries go into the store, for the panel to ask for. */
export async function openSketch(root, file) {
  const { elements, images: carried } = await readSketchFile(root, file);
  await images.keep(carried);
  return elements;
}

/** The text of an error for the user: a SketchError's text from i18n.js, else its own message. */
export const messageOf = (error) => (error?.key ? i18n.t(`error.${error.key}`, error.vars) : String(error?.message || error));

/** Runs `fn`, giving its error the user's words. */
async function friendly(fn) {
  try { return await fn(); } catch (error) { throw new Error(messageOf(error), { cause: error }); }
}

export function rootOf(context) {
  const root = context?.project?.root;
  if (!root) throw new Error(i18n.t('openProject'));
  return root;
}

const changed = () => sidebar.emit('sketches', {});

/**
 * Opens `what` in the sketch panel of the handler's window: a file, or `{ new: true }` for a new unsaved sketch. The
 * panel takes it on open and on 'pending'.
 */
export async function show(context, what) {
  pending.set(context?.window, what);
  await panels.open(PANEL);
  panels.emit(PANEL, 'pending', {});
}

/** A data: URL of a PNG as its bytes; throws for anything else. */
function pngBytes(dataUrl) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  const bytes = match ? Buffer.from(match[1], 'base64') : null;
  if (!bytes || bytes.length > MAX_PNG_BYTES) throw new SketchError('badImage');
  return bytes;
}

/** Writes the panel's PNG of a sketch where agents can read it. → its absolute path. */
async function savePng(base, dataUrl) {
  const dir = path.join(storagePath, 'previews');
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, `${base}-${Date.now()}.png`);
  await fs.writeFile(target, pngBytes(dataUrl));
  return target;
}

const MAX_SVG_CHARS = 20 * 1024 * 1024;
let lastExport = null;
let lastDir = null; // the folder of the last export, suggested the next time

/** An SVG's text from the panel; throws for anything else. */
function svgText(text) {
  if (typeof text !== 'string' || !text.startsWith('<svg') || text.length > MAX_SVG_CHARS) throw new SketchError('badImage');
  return text;
}

/** Shows a file in the Finder (Explorer, the file manager): `target`, else the last export. */
export function reveal(target = lastExport) {
  if (!target) return;
  const [command, args] = {
    darwin: ['open', ['-R', target]],
    win32: ['explorer', [`/select,${target}`]],
  }[process.platform] || ['xdg-open', [path.dirname(target)]];
  execFile(command, args, () => {});
}

export const handlers = {
  list: (args, ctx) => listSketches(rootOf(ctx)),
  load: ({ file }, ctx) => friendly(() => openSketch(rootOf(ctx), file)),
  // Pasted or dropped: the picture into the store. → its id.
  addImage: ({ data }) => friendly(() => images.add(data)),
  // The pictures the panel shows (`{ id: data URL }`), from the store, else from the sketch's file (changed elsewhere).
  images: ({ ids = [], file }, ctx) => friendly(async () => {
    const found = await images.get(ids);
    if (file && ids.some((id) => !found[id])) {
      await openSketch(rootOf(ctx), file).catch(() => null);
      return images.get(ids);
    }
    return found;
  }),
  // Saves and answers with the file's text, so the panel knows its own change when the file changes on disk.
  save: ({ file, elements }, ctx) => friendly(async () => {
    const clean = cleanElements(elements);
    const text = await writeSketch(rootOf(ctx), file, clean, await picturesOf(clean));
    changed();
    return text;
  }),
  take: (args, ctx) => {
    const file = pending.get(ctx?.window) || null;
    pending.delete(ctx?.window);
    return file;
  },
  open: ({ file }, ctx) => show(ctx, file),
  // Nieuwe schets: the panel starts an unsaved one; nothing is written until Opslaan.
  create: (args, ctx) => show(ctx, { new: true }),
  // Opslaan of an unsaved sketch: a name, then sketches/<name>.sketch.svg with its elements. → the file, or null.
  saveNew: ({ elements }, ctx) => friendly(async () => {
    const root = rootOf(ctx);
    const name = await dialogs.prompt({ title: i18n.t('saveTitle'), label: i18n.t('name'), value: i18n.t('newName'), confirm: i18n.t('save') });
    if (!name?.trim()) return null;
    const clean = cleanElements(elements);
    const file = await createSketch(root, name, clean, await picturesOf(clean));
    changed();
    return file;
  }),
  rename: ({ file }, ctx) => friendly(async () => {
    const name = await dialogs.prompt({ title: i18n.t('renameTitle'), label: i18n.t('name'), value: nameOf(file), confirm: i18n.t('rename') });
    if (!name?.trim()) return null;
    const to = await renameSketch(rootOf(ctx), file, name);
    changed();
    panels.emit(PANEL, 'renamed', { from: file, to });
    return to;
  }),
  remove: ({ file }, ctx) => friendly(async () => {
    const sure = await dialogs.confirm({ title: i18n.t('removeTitle', { name: nameOf(file) }), subtitle: i18n.t('removeSubtitle'), destructive: true });
    if (!sure) return false;
    await deleteSketch(rootOf(ctx), file);
    changed();
    panels.emit(PANEL, 'removed', { file });
    return true;
  }),
  // Exporteren: a PNG (drawn by the panel) or an SVG, where the user says in the native "Opslaan als" (the sketch's
  // folder suggested, then the folder chosen last). On a Stellar without that dialog: next to the sketch. → its path,
  // or null when cancelled.
  export: ({ file, name, format, data }, ctx) => friendly(async () => {
    const root = rootOf(ctx);
    const bytes = format === 'png' ? pngBytes(data) : svgText(data);
    const base = file ? nameOf(file) : slug(name) || i18n.t('newName');
    const suggested = path.join(lastDir || (file ? path.dirname(inside(root, file)) : root), `${base}.${format}`);
    const chosen = dialogs.saveFile
      ? await dialogs.saveFile({ title: i18n.t('exportTitle'), defaultPath: suggested, filters: [{ name: format.toUpperCase(), extensions: [format] }] })
      : suggested;
    if (!chosen) return null;
    const target = chosen.toLowerCase().endsWith(`.${format}`) ? chosen : `${chosen}.${format}`;
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    lastDir = path.dirname(target);
    lastExport = target;
    const inProject = !path.relative(root, target).startsWith('..');
    notify({
      body: i18n.t('savedAs', { file: inProject ? path.relative(root, target) : path.basename(target) }),
      action: { label: i18n.t('reveal'), command: 'sketchpad.reveal', args: { path: target } },
    });
    return target;
  }),
  copied: () => notify.success(i18n.t('copied')),
  chats: async () => (await chats.list()).map(({ id, title }) => ({ id, title })),
  // The sketch as a picture in a chat: an open one (`chat`), or a new one.
  sendToChat: ({ file, name, chat, png }, ctx) => friendly(async () => {
    rootOf(ctx);
    const title = file ? nameOf(file) : name || i18n.t('untitled');
    const image = await savePng(slug(title) || 'schets', png);
    const message = file ? i18n.t('chatMessage', { name: title, image, file }) : i18n.t('chatMessageUnsaved', { name: title, image });
    if (chat) await chats.send(chat, message);
    else await chats.new({ prompt: message, title });
    notify.success(i18n.t('sent'));
  }),
  failed: ({ title, message }) => notify.error({ title, body: message }),
};
