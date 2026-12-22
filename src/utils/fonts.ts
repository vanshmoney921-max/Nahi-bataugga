import type { TextItem } from '../types/folio';

export type FolioFontFamily = TextItem['fontFamily'];

export interface FontStyleOption {
  id: FolioFontFamily;
  label: string;
  short: string;
  cssFamily: string;
  sample: string;
}

export const FONT_OPTIONS: FontStyleOption[] = [
  {
    id: 'sans',
    label: 'Clean Sans',
    short: 'Sans',
    cssFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    sample: 'Aa',
  },
  {
    id: 'serif',
    label: 'Book Serif',
    short: 'Serif',
    cssFamily: '"Lora", Georgia, serif',
    sample: 'Aa',
  },
  {
    id: 'mono',
    label: 'Typewriter Mono',
    short: 'Mono',
    cssFamily: '"JetBrains Mono", ui-monospace, monospace',
    sample: 'Aa',
  },
  {
    id: 'handwriting',
    label: 'Handwriting',
    short: 'Hand',
    cssFamily: '"Caveat", "Comic Sans MS", cursive',
    sample: 'Aa',
  },
  {
    id: 'cursive',
    label: 'Script Cursive',
    short: 'Script',
    cssFamily: '"Dancing Script", "Brush Script MT", cursive',
    sample: 'Aa',
  },
  {
    id: 'display',
    label: 'Editorial Title',
    short: 'Title',
    cssFamily: '"Playfair Display", Georgia, serif',
    sample: 'Aa',
  },
];

export function getFontCss(family: FolioFontFamily | undefined): string {
  const found = FONT_OPTIONS.find((f) => f.id === family);
  return found ? found.cssFamily : FONT_OPTIONS[0].cssFamily;
}
