import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<[string, string]> = [
  ['P', 'Fountain Pen'],
  ['B', 'Tilt Brush'],
  ['H', 'Highlighter'],
  ['E', 'Eraser'],
  ['V', 'Pan / Select'],
  ['S', 'Lasso Select'],
  ['L', 'Laser Pointer'],
  ['A', 'Occlusion Tape'],
  ['T', 'Text Box'],
  ['R', 'Toggle Ruler'],
  ['G', 'Toggle Reading Focus Band'],
  ['F', 'Toggle Zen Mode'],
  ['Ctrl/Cmd + Z', 'Undo'],
  ['Ctrl/Cmd + Shift + Z', 'Redo'],
  ['Ctrl/Cmd + K', 'Command Palette'],
  ['← / → or PgUp / PgDn', 'Previous / Next Page'],
  ['?', 'Open Shortcuts Guide'],
  ['Esc', 'Close Popover / Modal'],
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs"
      >
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-slate-100">
            <Keyboard className="w-4 h-4 text-blue-600" />
            <span>Keyboard Shortcuts</span>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80"
            >
              <span className="text-slate-700 dark:text-slate-200">{desc}</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-mono text-[10px] font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                {keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
