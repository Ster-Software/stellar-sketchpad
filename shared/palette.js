// The colours and line widths of a sketch. A sketch keeps a colour's key ('ink', 'red', …), not its value: in the panel
// ink is the theme's foreground and the others have a shade for light and one for dark, and an exported .svg carries
// both (prefers-color-scheme), so a sketch reads well in either.

export const COLORS = [
  { key: 'ink', light: '#1e1e1e', dark: '#e9e9e9' },
  { key: 'red', light: '#e03131', dark: '#ff6b6b' },
  { key: 'orange', light: '#e8590c', dark: '#ffa94d' },
  { key: 'green', light: '#2f9e44', dark: '#69db7c' },
  { key: 'blue', light: '#1971c2', dark: '#74c0fc' },
  { key: 'purple', light: '#7048e8', dark: '#b197fc' },
];
export const COLOR_KEYS = COLORS.map((c) => c.key);
export const DEFAULT_COLOR = 'ink';

export const WIDTHS = { s: 2, m: 4, l: 8 };
export const WIDTH_KEYS = Object.keys(WIDTHS);
export const DEFAULT_WIDTH = 'm';
/** Text size per width. */
export const TEXT_SIZES = { s: 16, m: 24, l: 36 };

const byKey = Object.fromEntries(COLORS.map((c) => [c.key, c]));

/** The colour to draw `key` with: in the panel ink follows the theme (`var(--foreground)`). */
export function colorValue(key, dark, { panel = false } = {}) {
  if (panel && key === 'ink') return 'var(--foreground)';
  const color = byKey[key] || byKey[DEFAULT_COLOR];
  return dark ? color.dark : color.light;
}

/** The paper under a sketch and its dots, for the .svg file (the panel uses the theme's background). */
export const PAPER = { light: '#ffffff', dark: '#1a1a1a' };
export const DOTS = { light: '#d4d4d4', dark: '#3d3d3d' };
/** The distance between the dots, in sketch units. */
export const GRID = 24;
