// The pictures pasted into sketches, kept by their content (SHA-1 and type) in the extension's own folder, outside
// the project: the panel puts one here when it is pasted and asks for them by id when it shows a sketch; a saved
// sketch carries the ones it uses in its file, and they come back here when it is opened.
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { IMAGE_ID } from '../shared/elements.js';
import { isImageData } from '../shared/sketchFile.js';

const EXTENSIONS = { png: 'png', jpeg: 'jpg', webp: 'webp', gif: 'gif' };
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

/** The store in `dir`: `{ add(dataUrl) → id, get(ids) → { id: data URL }, keep(images) }`. */
export function createImageStore(dir) {
  const fileOf = (id) => path.join(dir, id);
  return {
    /** Keeps a picture (a data: URL) and answers its id; the same picture always gets the same id. */
    async add(data) {
      if (!isImageData(data)) throw Object.assign(new Error('badImage'), { key: 'badImage', vars: {} });
      const [, type, base64] = /^data:image\/(\w+);base64,(.+)$/.exec(data);
      const bytes = Buffer.from(base64, 'base64');
      const id = `${crypto.createHash('sha1').update(bytes).digest('hex')}.${EXTENSIONS[type]}`;
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(fileOf(id), bytes, { flag: 'wx' }).catch((error) => { if (error.code !== 'EEXIST') throw error; });
      return id;
    },
    /** The pictures of `ids` that are here, as data: URLs. */
    async get(ids) {
      const found = await Promise.all([...new Set(ids)].filter((id) => IMAGE_ID.test(id)).map(async (id) => {
        try { return [id, `data:${TYPES[id.split('.').pop()]};base64,${(await fs.readFile(fileOf(id))).toString('base64')}`]; } catch { return null; }
      }));
      return Object.fromEntries(found.filter(Boolean));
    },
    /** Keeps the pictures a sketch file carried (`{ id: data URL }`). */
    async keep(images) {
      await Promise.all(Object.values(images || {}).map((data) => this.add(data).catch(() => null)));
    },
  };
}
