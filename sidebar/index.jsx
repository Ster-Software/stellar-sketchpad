// The Sketchpad sidebar: the project's saved sketches, newest first; a click opens one in the sketch panel, + in the
// section's header starts a new (unsaved) one, right-click for the rest.
import { useCallback, useEffect, useState } from 'react';
import { useExtension, usePanelEvent, useStellar, useT } from 'stellar';
import { ContextMenu, Empty, Icon, IconButton, ListRow, Section, Sections } from 'stellar/ui';

function when(modified, locale) {
  const date = new Date(modified);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

export default function SketchpadSidebar() {
  const extension = useExtension();
  const stellar = useStellar();
  const t = useT();
  const [sketches, setSketches] = useState(null);
  const [menu, setMenu] = useState(null); // { at, file }
  const reload = useCallback(() => extension.call('list').then(setSketches, () => setSketches((s) => s || [])), [extension]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => extension.on('sketches', reload), [extension, reload]);
  usePanelEvent('files', reload);

  const failed = (title) => (e) => extension.call('failed', { title, message: e.message }).catch(() => {});
  const create = () => extension.call('create').catch(failed(t('newSketch')));
  const open = (file) => extension.call('open', { file }).catch(failed(t('openFailed')));
  const items = (file) => [
    { label: t('open'), icon: 'Palette', onClick: () => open(file) },
    { label: t('rename'), icon: 'Pencil', onClick: () => extension.call('rename', { file }).catch(failed(t('rename'))) },
    { label: t('openInEditor'), icon: 'OpenInEditor', onClick: () => stellar.openFile(file) },
    { separator: true },
    { label: t('remove'), icon: 'Trash2', destructive: true, onClick: () => extension.call('remove', { file }).catch(failed(t('remove'))) },
  ];

  if (!sketches) return null;
  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <Sections id="sketchpad">
        <Section id="sketches" title={t('sketches')} count={sketches.length}
          actions={<IconButton size="xs" icon="Plus" title={t('newSketch')} onClick={create} />}>
          {sketches.length === 0 && <Empty className="min-h-16 text-xs">{t('noSketches')}</Empty>}
          {sketches.map((s) => (
            <ListRow key={s.file} onClick={() => open(s.file)}
              onContextMenu={(e) => { e.preventDefault(); setMenu({ at: { x: e.clientX, y: e.clientY }, file: s.file }); }}>
              <Icon name="Palette" size={14} />
              <span className="min-w-0 flex-1 truncate text-foreground">{s.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{when(s.modified, t('locale'))}</span>
            </ListRow>
          ))}
        </Section>
      </Sections>
      {menu && <ContextMenu at={menu.at} items={items(menu.file)} onClose={() => setMenu(null)} />}
    </div>
  );
}
