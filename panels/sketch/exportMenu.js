// Exporteren as a submenu of ⋮ (a small choice: a menu): file type, size (PNG) and background as groups to tick, the
// menu staying open, then Exporteren… at the bottom, which asks where (Opslaan als). The choice is kept by the panel.

export const EXPORT_DEFAULTS = { format: 'png', scale: 2, background: 'white' };
const SCALES = [1, 2, 3, 4];

/**
 * The submenu's items. `choice`: the current choice; `onChoose(patch)`; `size`: the sketch at 1× (`{ width, height }`);
 * `onExport()`.
 */
export function exportItems({ t, choice, onChoose, size, onExport }) {
  const group = (heading, key, options) => [
    { heading },
    ...options.map(({ value, label, description }) => ({
      label, description, checked: choice[key] === value, keepOpen: true, onClick: () => onChoose({ [key]: value }),
    })),
    { separator: true },
  ];
  return [
    ...group(t('fileType'), 'format', [{ value: 'png', label: 'PNG' }, { value: 'svg', label: 'SVG' }]),
    ...(choice.format === 'png'
      ? group(t('size'), 'scale', SCALES.map((s) => ({ value: s, label: `${s}×`, description: `${size.width * s} × ${size.height * s} px` })))
      : []),
    ...group(t('background'), 'background', ['white', 'dots', 'none'].map((value) => ({ value, label: t(`backgrounds.${value}`) }))),
    { label: t('exportNow'), icon: 'Download', onClick: onExport },
  ];
}
