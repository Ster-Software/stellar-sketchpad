// The sketches of a project: .sketch.svg files anywhere in it (new ones in sketches/), read, written, renamed and
// removed. Paths are relative to the project and must stay inside it.
import fs from 'node:fs/promises';
import path from 'node:path';
import { EXTENSION, parseSketch, toSketchSvg } from '../shared/sketchFile.js';

export const FOLDER = 'sketches';
const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', 'out', '.next', '.expo', 'Pods',
  'DerivedData', '.gradle', 'target', 'vendor', '.cache', 'coverage', '.turbo']);
const MAX_DEPTH = 8;
const MAX_ENTRIES = 20000;

/** An error whose text is in i18n.js (error.<key>). */
export class SketchError extends Error {
  constructor(key, vars = {}) {
    super(key);
    this.key = key;
    this.vars = vars;
  }
}

/** `file` inside `root` as an absolute path of a .sketch.svg; throws otherwise. */
export function inside(root, file) {
  const full = path.resolve(root, String(file || ''));
  const rel = path.relative(root, full);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new SketchError('outside', { file });
  if (!full.endsWith(EXTENSION)) throw new SketchError('notSketch', { file });
  return full;
}

/** "Mijn schets" → "mijn-schets"; empty for a name without letters or digits. */
export const slug = (name) => String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

/** The name a file shows as: its base name without .sketch.svg. */
export const nameOf = (file) => path.basename(file).slice(0, -EXTENSION.length);

/** The project's sketches, newest first: `[{ file, name, modified }]`. */
export async function listSketches(root) {
  const found = [];
  let seen = 0;
  async function walk(dir, depth) {
    if (depth > MAX_DEPTH || seen > MAX_ENTRIES) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    seen += entries.length;
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && !SKIP.has(entry.name)) await walk(full, depth + 1);
      else if (entry.isFile() && entry.name.endsWith(EXTENSION)) {
        const stat = await fs.stat(full);
        found.push({ file: path.relative(root, full), name: nameOf(full), modified: stat.mtimeMs });
      }
    }
  }
  await walk(root, 0);
  return found.sort((a, b) => b.modified - a.modified);
}

/** A free file name in `dir` for `name`: name.sketch.svg, else name-2.sketch.svg, … */
async function freeFile(root, dir, name) {
  const base = slug(name) || 'schets';
  for (let n = 1; n < 1000; n += 1) {
    const file = path.join(dir, `${n === 1 ? base : `${base}-${n}`}${EXTENSION}`);
    try { await fs.access(path.join(root, file)); } catch { return file; }
  }
  throw new SketchError('noName', { name });
}

export async function readSketch(root, file) {
  let text;
  try { text = await fs.readFile(inside(root, file), 'utf8'); } catch (error) {
    if (error.code === 'ENOENT') throw new SketchError('gone', { file });
    throw error;
  }
  try { return parseSketch(text); } catch { throw new SketchError('notSketch', { file }); }
}

export async function writeSketch(root, file, elements) {
  const full = inside(root, file);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, toSketchSvg(elements));
}

/** A new, empty sketch in sketches/. → its file. */
export async function createSketch(root, name, elements = []) {
  const file = await freeFile(root, FOLDER, name);
  await writeSketch(root, file, elements);
  return file;
}

/** Renames a sketch in its own folder. → its new file. */
export async function renameSketch(root, file, name) {
  const from = inside(root, file);
  const to = await freeFile(root, path.dirname(path.relative(root, from)), name);
  await fs.rename(from, path.join(root, to));
  return to;
}

export async function deleteSketch(root, file) {
  await fs.rm(inside(root, file));
}
