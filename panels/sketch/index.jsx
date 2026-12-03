// The sketch panel: an endless canvas with the tools on top and zoom at the bottom. It starts as an unsaved sketch
// (kept with the panel, no file); Opslaan (⌘S) asks a name and makes it a .sketch.svg in the project. From then on every
// change is saved a moment later, and a change to the file from elsewhere (an agent drawing in it) comes in as one
// undoable step. A picture pasted (⌘V) or dropped lands in view, to draw over and to move. Keys: the tools' letters,
// ⌘Z / ⇧⌘Z, ⌘S, ⌘V, Delete for the selection, Space held to pan.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useExtension, useFile, usePanelEvent, usePanelState, useStellar, useT } from 'stellar';
import { parseSketch, toPictureSvg } from '../../shared/sketchFile.js';
import { DEFAULT_COLOR, DEFAULT_WIDTH } from '../../shared/palette.js';
import { imageIds, placedImage } from '../../shared/elements.js';
import { clipboardPicture, pictureFile, readPicture } from './pictures.js';
import { Canvas } from './Canvas.jsx';
import { fit, START, toSketch, zoomAt } from './camera.js';
import { EXPORT_DEFAULTS, exportItems } from './exportMenu.js';
import { Header } from './Header.jsx';
import { sketchPng } from './png.js';
import { Toolbar } from './Toolbar.jsx';
import { TOOLS } from '../../shared/tools.js';
import { useHistory } from './useHistory.js';
import { ZoomBar } from './ZoomBar.jsx';

const SAVE_AFTER_MS = 400;
const KEPT_WRITES = 8;
const PASTE_TWICE_MS = 800;
const isDark = () => document.documentElement.classList.contains('dark');
const typing = (e) => e.target.closest?.('input, textarea, [contenteditable="true"]');
const nameOf = (file) => String(file || '').split('/').pop().replace(/\.sketch\.svg$/, '');

/** The canvas element's size, followed. */
function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, size];
}

export default function SketchPanel() {
  const extension = useExtension();
  const stellar = useStellar();
  const t = useT();
  const [file, setFile] = usePanelState('file', null);
  const [tool, setTool] = usePanelState('tool', 'pen');
  const [style, setStyle] = usePanelState('style', { color: DEFAULT_COLOR, width: DEFAULT_WIDTH });
  const [exportChoice, setExportChoice] = usePanelState('export', EXPORT_DEFAULTS);
  const [camera, setCamera] = usePanelState('camera', START);
  const [draft, setDraft] = usePanelState('draft', []); // the unsaved sketch's elements
  const [selected, setSelected] = useState(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [dark, setDark] = useState(isDark);
  const [loaded, setLoaded] = useState(false);
  const [boxRef, size] = useSize();
  const history = useHistory([]);
  const [images, setImages] = useState({}); // the pictures shown: { id: data URL }
  const written = useRef([]); // the file's texts this panel wrote, newest last
  const saveTimer = useRef(null);
  const savedNow = useRef(null); // the file just made from the unsaved sketch: no need to load it again
  const onDisk = useFile(file || '');

  usePanelEvent('theme', () => setDark(isDark()));
  const failed = useCallback((title) => (e) => extension.call('failed', { title, message: e.message }).catch(() => {}), [extension]);

  // A sketch asked for from the sidebar or an agent, or a new unsaved one (Nieuwe schets).
  const take = useCallback(() => extension.call('take').then((next) => {
    if (next?.new) { setDraft([]); setFile(null); history.reset([]); setLoaded(true); return; }
    if (next) setFile(next);
  }), [extension, setFile, setDraft, history]);
  useEffect(() => { take(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => extension.on('pending', take), [extension, take]);
  useEffect(() => extension.on('renamed', ({ from, to }) => { if (from === file) setFile(to); }), [extension, file, setFile]);
  useEffect(() => extension.on('removed', ({ file: gone }) => { if (gone === file) { setDraft([]); setFile(null); } }), [extension, file, setFile, setDraft]);

  // A file: load it and show all of it (not the one just saved from here). No file: the unsaved sketch.
  useEffect(() => {
    setSelected(null);
    if (!file) { history.reset(draft); setLoaded(true); return; }
    if (savedNow.current === file) { savedNow.current = null; setLoaded(true); return; }
    setLoaded(false);
    extension.call('load', { file }).then((list) => {
      history.reset(list);
      setLoaded(true);
      if (size.width) setCamera(fit(list, size.width, size.height));
    }, (e) => { failed(t('openFailed'))(e); setFile(null); });
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  // The pictures of what is shown, asked for once each (the store has them, or the sketch's file).
  const asked = useRef(new Set());
  useEffect(() => {
    const missing = imageIds(history.elements).filter((id) => !images[id] && !asked.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => asked.current.add(id));
    extension.call('images', { ids: missing, file }).then((found) => setImages((now) => ({ ...now, ...found })), () => {});
  }, [history.elements, file]); // eslint-disable-line react-hooks/exhaustive-deps

  // The file changed on disk, not by this panel: take it over as one step that can be undone.
  useEffect(() => {
    if (!loaded || typeof onDisk !== 'string' || written.current.includes(onDisk)) return;
    try { history.commit(parseSketch(onDisk)); } catch { /* not a sketch (any more): keep what is shown */ }
  }, [onDisk]); // eslint-disable-line react-hooks/exhaustive-deps

  // The unsaved sketch is kept with the panel; a file is saved a moment after every change.
  useEffect(() => {
    if (!loaded) return undefined;
    if (!file) { setDraft(history.elements); return undefined; }
    clearTimeout(saveTimer.current);
    const elements = history.elements;
    saveTimer.current = setTimeout(() => {
      extension.call('save', { file, elements })
        .then((text) => { written.current = [...written.current, text].slice(-KEPT_WRITES); }, failed(t('saveFailed')));
    }, SAVE_AFTER_MS);
    return () => clearTimeout(saveTimer.current);
  }, [history.elements]); // eslint-disable-line react-hooks/exhaustive-deps

  const removeSelected = () => {
    if (!selected) return;
    history.commit(history.elements.filter((el) => el.id !== selected));
    setSelected(null);
  };

  const onKeyDown = (e) => {
    if (typing(e)) return;
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && key === 'z') { e.preventDefault(); if (e.shiftKey) history.redo(); else history.undo(); return; }
    if (mod && key === 's') { e.preventDefault(); if (!file) saveNew(); return; }
    // ⌘V: the picture on the clipboard, read here (Stellar's Edit menu only pastes into text fields).
    if (mod && key === 'v') { e.preventDefault(); pasteFromClipboard(); return; }
    // ⌘C (or Ctrl+C): the whole sketch as a picture on the clipboard, to paste in a chat or a document.
    if (mod && key === 'c') { e.preventDefault(); copySketch(); return; }
    if (mod) return;
    if (e.key === ' ') { e.preventDefault(); setSpaceHeld(true); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); return; }
    if (e.key === 'Escape') { setSelected(null); return; }
    const match = TOOLS.find((item) => item.key === key);
    if (match) setTool(match.id);
  };

  const name = file ? nameOf(file) : t('untitled');

  /** A picture (a Blob) into the sketch: in the store, then centred on `at` (else the middle of the view), selected. */
  const addPicture = async (blob, at) => {
    try {
      const { data, width, height } = await readPicture(blob);
      const id = await extension.call('addImage', { data });
      setImages((now) => ({ ...now, [id]: data }));
      const center = at || toSketch(camera, size.width / 2, size.height / 2);
      const max = (Math.min(size.width, size.height) * 0.6) / camera.zoom || 600;
      const picture = placedImage(id, width, height, center, max);
      history.commit([...history.elements, picture]);
      setTool('select');
      setSelected(picture.id);
    } catch (e) { failed(t('pasteFailed'))(e); }
  };
  // ⌘V is read from the clipboard by the key; a paste event that comes as well (the Edit menu) is the same paste.
  const lastPaste = useRef(0);
  const rootRef = useRef(null); // gets the focus on a click in the canvas, so ⌘V and the keys come here
  const pasteFromClipboard = async () => {
    lastPaste.current = Date.now();
    const picture = await clipboardPicture();
    if (picture) addPicture(picture);
  };
  const onPaste = (e) => {
    if (typing(e)) return;
    const picture = pictureFile(e.clipboardData?.items);
    if (!picture) return;
    e.preventDefault();
    if (Date.now() - lastPaste.current < PASTE_TWICE_MS) return;
    lastPaste.current = Date.now();
    addPicture(picture);
  };
  const onDrop = (e) => {
    const picture = pictureFile(e.dataTransfer?.files);
    if (!picture) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    addPicture(picture, toSketch(camera, e.clientX - rect.left, e.clientY - rect.top));
  };
  // Opslaan: a name, then a .sketch.svg in sketches/ with what is drawn; the unsaved sketch is done.
  const saveNew = () => extension.call('saveNew', { elements: history.elements }).then((made) => {
    if (!made) return;
    savedNow.current = made;
    written.current = [];
    setDraft([]);
    setFile(made);
  }, failed(t('saveFailed')));

  const send = async (chat) => {
    try {
      const png = await sketchPng(history.elements, { images });
      await extension.call('sendToChat', { file, name, chat, png });
    } catch (e) { failed(t('sendFailed'))(e); }
  };

  const create = () => extension.call('create').catch(failed(t('newSketch')));
  // Nieuwe schets on an unsaved one: start over (undoable); on a file: the panel goes to a new unsaved one.
  const exportSketch = async () => {
    const elements = history.elements;
    const choice = { ...EXPORT_DEFAULTS, ...exportChoice };
    try {
      const data = choice.format === 'png'
        ? await sketchPng(elements, { scale: choice.scale, background: choice.background, images })
        : toPictureSvg(elements, { scale: 1, background: choice.background, images }).svg;
      await extension.call('export', { file, name, format: choice.format, data });
    } catch (e) { failed(t('exportFailed'))(e); }
  };
  const copyImage = async () => {
    try {
      const blob = await (await fetch(await sketchPng(history.elements, { images }))).blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      await extension.call('copied');
    } catch (e) { failed(t('copyFailed'))(e); }
  };
  // ⌘C comes as a key; a copy event that comes as well (the Edit menu) is the same copy.
  const lastCopy = useRef(0);
  const copySketch = () => {
    if (!history.elements.length || Date.now() - lastCopy.current < PASTE_TWICE_MS) return;
    lastCopy.current = Date.now();
    copyImage();
  };
  const onCopy = (e) => {
    if (typing(e)) return;
    e.preventDefault();
    copySketch();
  };

  const menu = [
    ...(file ? [
      { label: t('rename'), icon: 'Pencil', onClick: () => extension.call('rename', { file }).catch(failed(t('rename'))) },
      { label: t('openInEditor'), icon: 'OpenInEditor', onClick: () => stellar.openFile(file) },
      { separator: true },
    ] : []),
    { label: t('export'), icon: 'Download', disabled: !history.elements.length, items: exportItems({
      t,
      choice: { ...EXPORT_DEFAULTS, ...exportChoice },
      onChoose: (patch) => setExportChoice((c) => ({ ...EXPORT_DEFAULTS, ...c, ...patch })),
      size: toPictureSvg(history.elements, { scale: 1 }),
      onExport: exportSketch,
    }) },
    { label: t('copyImage'), icon: 'Copy', disabled: !history.elements.length, onClick: copyImage },
    { separator: true },
    { label: t('clear'), icon: 'X', disabled: !history.elements.length, onClick: () => { history.commit([]); setSelected(null); } },
    { label: t('newSketch'), icon: 'Plus', onClick: () => (file ? create() : history.commit([])) },
    ...(file ? [
      { separator: true },
      { label: t('remove'), icon: 'Trash2', destructive: true, onClick: () => extension.call('remove', { file }).catch(failed(t('remove'))) },
    ] : []),
  ];

  return (
    <div ref={rootRef} data-panel-edge="" tabIndex={-1} className="flex h-full min-h-0 flex-col outline-none"
      onPointerDownCapture={(e) => { if (!typing(e) && !e.target.closest('button, [role=menu]')) rootRef.current?.focus({ preventScroll: true }); }}
      onKeyDown={onKeyDown} onKeyUp={(e) => { if (e.key === ' ') setSpaceHeld(false); }} onPaste={onPaste} onCopy={onCopy}>
      <Header name={name} history={history} onSend={send} canSend={history.elements.length > 0} menu={menu}
        onSave={file ? null : saveNew} />
      <div ref={boxRef} className="relative min-h-0 flex-1 bg-background" onDrop={onDrop}
        onDragOver={(e) => { if (Array.from(e.dataTransfer?.types || []).includes('Files')) e.preventDefault(); }}>
        {loaded && (
          <>
            <Canvas elements={history.elements} onCommit={history.commit} tool={tool} style={style} camera={camera} onCamera={setCamera}
              size={size} selected={selected} onSelect={setSelected} spaceHeld={spaceHeld} dark={dark} images={images} />
            <Toolbar tool={tool} onTool={setTool} style={style} onStyle={(patch) => setStyle((s) => ({ ...s, ...patch }))} dark={dark} />
            <ZoomBar zoom={camera.zoom} onZoom={(zoom) => setCamera(zoomAt(camera, zoom, size.width / 2, size.height / 2))}
              onFit={() => setCamera(fit(history.elements, size.width, size.height))} />
          </>
        )}
      </div>
    </div>
  );
}
