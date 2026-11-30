// The elements with undo and redo: every change is a new list (nothing is changed in place), and the lists before it
// are kept, at most LIMIT.
import { useCallback, useState } from 'react';

const LIMIT = 200;

export function useHistory(initial = []) {
  const [state, setState] = useState({ past: [], present: initial, future: [] });
  /** A change the user made (undoable). */
  const commit = useCallback((next) => setState((s) => (next === s.present ? s : { past: [...s.past, s.present].slice(-LIMIT), present: next, future: [] })), []);
  /** Another sketch, or the file as it is now: no undo to before it. */
  const reset = useCallback((next) => setState({ past: [], present: next, future: [] }), []);
  const undo = useCallback(() => setState((s) => (s.past.length
    ? { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future] } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length
    ? { past: [...s.past, s.present], present: s.future[0], future: s.future.slice(1) } : s)), []);
  return { elements: state.present, commit, reset, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}
