// A pasted or dropped picture made ready for a sketch: at most MAX_SIDE px on its longest side (a screenshot of a big
// screen stays sharp, a photo doesn't make the file huge), PNG for PNGs and GIFs (they may be see-through), JPEG else.

const MAX_SIDE = 2048;
const JPEG_QUALITY = 0.88;

/** The first picture among clipboard or drop items/files, or null. */
export function pictureFile(list) {
  for (const item of Array.from(list || [])) {
    const file = item.kind === 'file' ? item.getAsFile() : item;
    if (file && /^image\/(png|jpeg|webp|gif)$/.test(file.type)) return file;
  }
  return null;
}

/** `file` (a Blob) → `{ data, width, height }`: a data: URL and its size in px. */
export async function readPicture(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const png = file.type === 'image/png' || file.type === 'image/gif';
  return { data: canvas.toDataURL(png ? 'image/png' : 'image/jpeg', JPEG_QUALITY), width, height };
}

/** The first picture on the clipboard (navigator.clipboard.read), or null when there is none or it can't be read. */
export async function clipboardPicture() {
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => /^image\/(png|jpeg|webp|gif)$/.test(t));
      if (type) return await item.getType(type);
    }
  } catch { /* no access, or nothing there */ }
  return null;
}
