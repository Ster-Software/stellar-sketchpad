// The dotted paper under the drawing, as in Freeform and tldraw: grey dots at a fixed spot in the sketch, so they pan
// and zoom with it. Zoomed far out the grid doubles until the dots are at least MIN_GAP px apart, zoomed far in it halves
// while they are more than MAX_GAP apart; they stay 1 px round.
import { useId } from 'react';
import { GRID } from '../../shared/palette.js';

const MIN_GAP = 14;
const MAX_GAP = 48;
const FINEST = GRID / 16;
const DOT_PX = 1.1;

export function Dots({ camera, size }) {
  const id = useId().replace(/:/g, '');
  let step = GRID;
  while (step * camera.zoom < MIN_GAP) step *= 2;
  while (step / 2 >= FINEST && step * camera.zoom > MAX_GAP) step /= 2;
  const width = size.width / camera.zoom;
  const height = size.height / camera.zoom;
  return (
    <>
      <defs>
        <pattern id={id} width={step} height={step} patternUnits="userSpaceOnUse">
          <circle className="fill-muted-foreground/35" cx={step / 2} cy={step / 2} r={DOT_PX / camera.zoom} />
        </pattern>
      </defs>
      <rect x={camera.x} y={camera.y} width={width || 1} height={height || 1} fill={`url(#${id})`} />
    </>
  );
}
