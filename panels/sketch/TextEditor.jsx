// Typing a text element in place: a field over the canvas at the text's spot and size. Done on a click elsewhere,
// ⌘↵ or Escape; Enter is a new line.
import { useEffect, useRef, useState } from 'react';
import { textBox } from '../../shared/elements.js';
import { colorValue } from '../../shared/palette.js';

export function TextEditor({ element, camera, dark, onDone }) {
  const ref = useRef(null);
  const [text, setText] = useState(element.text);
  const done = useRef(false);
  useEffect(() => { ref.current?.focus(); }, []);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    onDone(text);
  };
  const { size } = textBox(element);
  const lines = Math.max(1, text.split('\n').length);
  const columns = Math.max(4, ...text.split('\n').map((l) => l.length + 1));
  return (
    <textarea ref={ref} value={text} spellCheck={false} rows={lines} cols={columns}
      className="absolute m-0 resize-none overflow-hidden border-0 bg-transparent p-0 leading-[1.25] outline-none"
      style={{
        left: (element.x - camera.x) * camera.zoom,
        top: (element.y - camera.y) * camera.zoom,
        fontSize: size * camera.zoom,
        fontFamily: 'system-ui, sans-serif',
        color: colorValue(element.color, dark, { panel: true }),
      }}
      onChange={(e) => setText(e.target.value)} onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); finish(); }
      }} />
  );
}
