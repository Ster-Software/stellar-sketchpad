// The tools, floating at the top of the canvas as in Excalidraw and tldraw, each with its key (the chosen one filled); then colour and line
// width in one menu (a small choice: a menu).
import { useT } from 'stellar';
import { Button, Icon, Menu, Separator } from 'stellar/ui';
import { COLORS, WIDTH_KEYS, colorValue } from '../../shared/palette.js';
import { TOOLS } from '../../shared/tools.js';

/** A round dot of a colour, for the menu and its button. */
function Swatch({ color, dark }) {
  return <span className="inline-block size-3.5 shrink-0 rounded-full" style={{ background: colorValue(color, dark, { panel: true }) }} />;
}

function StyleMenu({ style, onStyle, dark }) {
  const t = useT();
  const items = [
    { heading: t('color') },
    ...COLORS.map((c) => ({ label: t(`colors.${c.key}`), leading: <Swatch color={c.key} dark={dark} />, checked: style.color === c.key, keepOpen: true,
      onClick: () => onStyle({ color: c.key }) })),
    { separator: true },
    { heading: t('width') },
    ...WIDTH_KEYS.map((w) => ({ label: t(`widths.${w}`), checked: style.width === w, keepOpen: true, onClick: () => onStyle({ width: w }) })),
  ];
  return (
    <Menu items={items} trigger={({ toggle, open }) => (
      <Button variant="ghost" size="sm" aria-label={t('style')} aria-expanded={open} onClick={toggle}>
        <Swatch color={style.color} dark={dark} />
      </Button>
    )} />
  );
}

export function Toolbar({ tool, onTool, style, onStyle, dark }) {
  const t = useT();
  return (
    <div className="absolute top-2 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-sm">
      {TOOLS.map((item) => (
        <Button key={item.id} variant={tool === item.id ? 'default' : 'ghost'} size="icon-sm" aria-pressed={tool === item.id}
          aria-label={t(`tools.${item.id}`)} title={`${t(`tools.${item.id}`)}  ${item.key.toUpperCase()}`} onClick={() => onTool(item.id)}>
          <Icon name={item.icon} size={15} />
        </Button>
      ))}
      <Separator orientation="vertical" className="mx-0.5 -my-1" />
      <StyleMenu style={style} onStyle={onStyle} dark={dark} />
    </div>
  );
}
