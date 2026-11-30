// An element drawn as SVG in the panel, from the same shapes as the .sketch.svg file (shared/render.js); colours as
// the panel shows them (ink follows the theme).
import { shapesOf } from '../../shared/render.js';
import { colorValue } from '../../shared/palette.js';

const camel = (name) => name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());

export function Shape({ element, dark }) {
  return shapesOf(element).map(({ tag: Tag, attrs, text }, i) => {
    const props = Object.fromEntries(Object.entries(attrs).map(([k, v]) => [
      camel(k), (k === 'stroke' || k === 'fill') && v !== 'none' ? colorValue(v, dark, { panel: true }) : v,
    ]));
    return <Tag key={i} {...props}>{text}</Tag>;
  });
}
