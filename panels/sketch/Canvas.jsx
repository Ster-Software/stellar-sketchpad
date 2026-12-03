// The drawing surface: an SVG that fills the panel, looked at through the camera. One gesture at a time: drawing a
// shape (a draft until the pointer is up), moving the selection, erasing, or panning (the hand, the middle button or
// Space held). Trackpad scroll pans, pinch or ⌘ + scroll zooms. Only a finished gesture is committed (one undo step).
import { useEffect, useRef, useState } from 'react';
import { bounds, elementAt, eraseAlong, inDrawOrder, isEmpty, moved, newId, resized } from '../../shared/elements.js';
import { panBy, toSketch, zoomAt } from './camera.js';
import { Dots } from './Dots.jsx';
import { Shape } from './Shapes.jsx';
import { WIDTHS, colorValue } from '../../shared/palette.js';
import { TextEditor } from './TextEditor.jsx';

const SHAPES = new Set(['line', 'arrow', 'rect', 'ellipse']);
const CURSORS = { select: 'cursor-default', hand: 'cursor-grab', text: 'cursor-text', eraser: 'cursor-none', pen: 'cursor-none' };
/** Tools that draw their own pointer: the eraser's circle, the pen's dot. */
const OWN_POINTER = new Set(['eraser', 'pen']);
const HIT_PX = 6;
/** The resize handle at a selected picture's bottom-right corner, on screen. */
const HANDLE_PX = 9;
/** The eraser's radius on screen; its circle follows the pointer. */
const ERASER_PX = 10;

/** With Shift: lines at steps of 15°, shapes square. */
function constrained(start, [x, y], type, shift) {
  if (!shift) return [x, y];
  const dx = x - start[0];
  const dy = y - start[1];
  if (type === 'line' || type === 'arrow') {
    const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
    const length = Math.hypot(dx, dy);
    return [start[0] + length * Math.cos(angle), start[1] + length * Math.sin(angle)];
  }
  const size = Math.max(Math.abs(dx), Math.abs(dy));
  return [start[0] + Math.sign(dx || 1) * size, start[1] + Math.sign(dy || 1) * size];
}

function useWheel(ref, onWheel) {
  const handler = useRef(onWheel);
  handler.current = onWheel;
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const listener = (e) => { e.preventDefault(); handler.current(e); };
    element.addEventListener('wheel', listener, { passive: false });
    return () => element.removeEventListener('wheel', listener);
  }, [ref]);
}

export function Canvas({ elements, onCommit, tool, style, camera, onCamera, size, selected, onSelect, spaceHeld, dark, images }) {
  const ref = useRef(null);
  const gesture = useRef(null);
  const [draft, setDraft] = useState(null);
  const [live, setLive] = useState(null); // the elements while moving or erasing
  const [editing, setEditing] = useState(null); // a text element being typed
  const [pointer, setPointer] = useState(null); // where the eraser's circle or the pen's dot is, in sketch units

  const local = (e) => {
    const rect = ref.current.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const point = (e) => toSketch(camera, ...local(e));
  const tolerance = HIT_PX / camera.zoom;
  const eraser = ERASER_PX / camera.zoom;

  useWheel(ref, (e) => {
    if (e.ctrlKey || e.metaKey) onCamera(zoomAt(camera, camera.zoom * Math.exp(-e.deltaY * 0.01), ...local(e)));
    else onCamera(panBy(camera, e.deltaX, e.deltaY));
  });

  const startText = (at) => {
    const existing = elementAt(elements, at, tolerance);
    if (existing?.type === 'text') setEditing(existing);
    else setEditing({ id: newId(), type: 'text', color: style.color, width: style.width, x: at[0], y: at[1], text: '', isNew: true });
  };

  const onPointerDown = (e) => {
    if (editing || (e.button !== 0 && e.button !== 1)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = point(e);
    if (e.button === 1 || tool === 'hand' || spaceHeld) {
      gesture.current = { kind: 'pan', last: local(e) };
      return;
    }
    if (tool === 'select') {
      // The corner of a selected picture: resize it.
      const chosen = elements.find((el) => el.id === selected);
      if (chosen?.type === 'image' && Math.hypot(at[0] - (chosen.x + chosen.w), at[1] - (chosen.y + chosen.h)) <= HANDLE_PX / camera.zoom) {
        gesture.current = { kind: 'resize', id: chosen.id, start: at, before: elements };
        return;
      }
      const hit = elementAt(elements, at, tolerance);
      onSelect(hit?.id || null);
      gesture.current = hit ? { kind: 'move', id: hit.id, start: at, before: elements } : null;
      return;
    }
    if (tool === 'eraser') {
      gesture.current = { kind: 'erase', last: at };
      setLive(eraseAlong(elements, at, at, eraser));
      return;
    }
    if (tool === 'text') { startText(at); return; }
    const base = { id: newId(), type: tool, color: style.color, width: style.width };
    gesture.current = { kind: 'draw', start: at };
    setDraft(tool === 'pen' ? { ...base, points: [at] } : { ...base, x1: at[0], y1: at[1], x2: at[0], y2: at[1] });
  };

  const onPointerMove = (e) => {
    if (OWN_POINTER.has(tool)) setPointer(point(e));
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pan') {
      const now = local(e);
      onCamera(panBy(camera, now[0] - g.last[0], now[1] - g.last[1]));
      g.last = now;
      return;
    }
    const at = point(e);
    if (g.kind === 'move') {
      const [dx, dy] = [at[0] - g.start[0], at[1] - g.start[1]];
      setLive(g.before.map((el) => (el.id === g.id ? moved(el, dx, dy) : el)));
    } else if (g.kind === 'resize') {
      setLive(g.before.map((el) => (el.id === g.id ? resized(el, at[0] - g.start[0]) : el)));
    } else if (g.kind === 'erase') {
      const from = g.last;
      g.last = at;
      setLive((now) => eraseAlong(now || elements, from, at, eraser));
    } else if (g.kind === 'draw') {
      setDraft((d) => {
        if (!d) return d;
        if (d.type === 'pen') {
          const last = d.points[d.points.length - 1];
          return Math.hypot(at[0] - last[0], at[1] - last[1]) * camera.zoom < 1.5 ? d : { ...d, points: [...d.points, at] };
        }
        const [x2, y2] = constrained(g.start, at, d.type, e.shiftKey);
        return { ...d, x2, y2 };
      });
    }
  };

  const onPointerUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'draw' && draft && !isEmpty(draft)) onCommit([...elements, draft]);
    if ((g.kind === 'move' || g.kind === 'erase' || g.kind === 'resize') && live) onCommit(live);
    setDraft(null);
    setLive(null);
  };

  const finishText = (text) => {
    const { isNew, ...el } = editing;
    setEditing(null);
    const next = text.trim() ? { ...el, text } : null;
    if (isNew) { if (next) onCommit([...elements, next]); return; }
    onCommit(next ? elements.map((e) => (e.id === el.id ? next : e)) : elements.filter((e) => e.id !== el.id));
  };

  const shown = (live || elements).filter((el) => el.id !== editing?.id);
  const selection = selected && shown.find((el) => el.id === selected);
  const box = selection && bounds(selection);
  const pad = 6 / camera.zoom;
  const cursor = spaceHeld || gesture.current?.kind === 'pan' ? 'cursor-grab' : CURSORS[tool] || 'cursor-crosshair';
  const view = `${camera.x} ${camera.y} ${size.width / camera.zoom || 1} ${size.height / camera.zoom || 1}`;

  return (
    <div className="relative size-full overflow-hidden">
      <svg ref={ref} className={`block size-full touch-none select-none ${cursor}`} viewBox={view}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onPointerLeave={() => setPointer(null)}
        onDoubleClick={(e) => { if (tool === 'select') { const hit = elementAt(elements, point(e), tolerance); if (hit?.type === 'text') setEditing(hit); } }}>
        <Dots camera={camera} size={size} />
        {inDrawOrder(shown).map((el) => <Shape key={el.id} element={el} dark={dark} images={images} />)}
        {draft && <Shape element={draft} dark={dark} />}
        {tool === 'pen' && pointer && !spaceHeld && (
          <circle className="pointer-events-none" style={{ fill: colorValue(style.color, dark, { panel: true }) }}
            cx={pointer[0]} cy={pointer[1]} r={WIDTHS[style.width] / 2} />
        )}
        {tool === 'eraser' && pointer && (
          <circle className="pointer-events-none fill-muted-foreground/15 stroke-muted-foreground" strokeWidth={1 / camera.zoom}
            cx={pointer[0]} cy={pointer[1]} r={eraser} />
        )}
        {box && (
          <rect className="fill-none stroke-ring" strokeWidth={1.5 / camera.zoom} strokeDasharray={`${4 / camera.zoom} ${3 / camera.zoom}`}
            x={box.x - pad} y={box.y - pad} width={box.w + pad * 2} height={box.h + pad * 2} rx={4 / camera.zoom} />
        )}
        {selection?.type === 'image' && (
          <rect className="fill-background stroke-ring" strokeWidth={1.5 / camera.zoom}
            x={selection.x + selection.w - 5 / camera.zoom} y={selection.y + selection.h - 5 / camera.zoom}
            width={10 / camera.zoom} height={10 / camera.zoom} rx={2 / camera.zoom} />
        )}
      </svg>
      {editing && <TextEditor element={editing} camera={camera} dark={dark} onDone={finishText} />}
    </div>
  );
}
