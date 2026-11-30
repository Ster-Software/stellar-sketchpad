// The panel's header: the sketch's name, Opslaan while it is unsaved, undo and redo, Naar chat (an open chat or a new
// one), and ⋮ for the rest.
// Pull it to move the panel.
import { useEffect, useState } from 'react';
import { useExtension, useT } from 'stellar';
import { Button, DragArea, IconButton, Menu } from 'stellar/ui';

function ChatMenu({ onSend, disabled }) {
  const extension = useExtension();
  const t = useT();
  const [list, setList] = useState([]);
  const load = () => extension.call('chats').then(setList, () => setList([]));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const items = [
    ...list.map((c) => ({ label: c.title || t('untitledChat'), icon: 'MessageSquare', onClick: () => onSend(c.id) })),
    ...(list.length ? [{ separator: true }] : []),
    { label: t('newChat'), icon: 'Plus', onClick: () => onSend(null) },
  ];
  return (
    <Menu items={items} trigger={({ toggle }) => (
      <IconButton icon="SendHorizontal" title={t('toChat')} disabled={disabled} onClick={() => { load(); toggle(); }} />
    )} />
  );
}

export function Header({ name, history, onSend, canSend, menu, onSave }) {
  const t = useT();
  return (
    <DragArea className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-1.5">
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
      {onSave && <Button size="sm" icon="Save" title="⌘S" onClick={onSave}>{t('save')}</Button>}
      <IconButton icon="Undo" title={`${t('undo')}  ⌘Z`} disabled={!history.canUndo} onClick={history.undo} />
      <IconButton icon="Redo" title={`${t('redo')}  ⇧⌘Z`} disabled={!history.canRedo} onClick={history.redo} />
      <ChatMenu onSend={onSend} disabled={!canSend} />
      <Menu items={menu} trigger={({ toggle }) => <IconButton icon="EllipsisVertical" title={t('more')} tooltip={false} onClick={toggle} />} />
    </DragArea>
  );
}
