// Zoom at the bottom right: out, the percentage (a click: 100 %), in, and everything in view.
import { useT } from 'stellar';
import { Button, IconButton } from 'stellar/ui';

export function ZoomBar({ zoom, onZoom, onFit }) {
  const t = useT();
  return (
    <div className="absolute right-2 bottom-2 z-10 flex items-center gap-0.5 rounded-lg border border-border bg-popover p-1 shadow-sm">
      <IconButton size="sm" icon="ZoomOut" title={t('zoomOut')} tooltip={false} onClick={() => onZoom(zoom / 1.25)} />
      <Button variant="ghost" size="sm" className="tabular-nums" onClick={() => onZoom(1)}>{Math.round(zoom * 100)}%</Button>
      <IconButton size="sm" icon="ZoomIn" title={t('zoomIn')} tooltip={false} onClick={() => onZoom(zoom * 1.25)} />
      <IconButton size="sm" icon="FitScreen" title={t('fit')} onClick={onFit} />
    </div>
  );
}
