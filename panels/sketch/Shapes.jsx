// An element drawn as SVG in the panel, from the same shapes as the .sketch.svg file (shared/render.js); colours as
// the panel shows them (ink follows the theme), pictures from the panel's own copies.
import { shapesOf } from '../../shared/render.js';
import { colorValue } from '../../shared/palette.js';

const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

/** `images`: `{ id: data URL }` for pictures; one that isn't there yet shows as a calm box. */
export function Shape({ element, dark, images = {} }) {
  if (element.type === 'image') {
    const href = images[element.image];
    if (!href) return <rect className="fill-muted" x={element.x} y={element.y} width={element.w} height={element.h} />;
    return <image href={href} x={element.x} y={element.y} width={element.w} height={element.h} preserveAspectRatio="none" />;
  }
  return shapesOf(element).map(({ tag: Tag, attrs, text }, i) => {
    const props = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [
      camel(k), (k === 'stroke' || k === 'fill') && v !== 'none' ? colorValue(v, dark, { panel: true }) : v,
    ]));
    return <Tag key={i} {...props}>{text}</Tag>;
  });
}
