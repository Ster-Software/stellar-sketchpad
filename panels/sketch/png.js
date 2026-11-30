// The sketch as a PNG data: URL, drawn by the browser from its picture SVG (light; `options` as toPictureSvg's: scale,
// background).
import { toPictureSvg } from '../../shared/sketchFile.js';

export function sketchPng(elements, options) {
  const { svg, width, height } = toPictureSvg(elements, options);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d').drawImage(image, 0, 0, width, height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('png'));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
