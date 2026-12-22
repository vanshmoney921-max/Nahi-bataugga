import React, { useRef, useState } from 'react';
import { CornerDownLeft, Delete, GripHorizontal, X } from 'lucide-react';

/** Safe pure-JS recursive-descent expression parser (NO eval / NO Function) */
function evaluateMath(raw: string): number | null {
  const s = raw
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, String(Math.PI));
  if (!s) return null;

  let pos = 0;
  const peek = () => s[pos] || '';

  const parseExpr = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = s[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = s[pos++];
      const rhs = parsePower();
      val = op === '*' ? val * rhs : val / rhs;
    }
    return val;
  };

  const parsePower = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      pos++;
      const val = parseExpr();
      if (peek() === ')') pos++;
      return val;
    }

    // Check function names: sin, cos, tan, sqrt, log, ln
    const fnMatch = s.slice(pos).match(/^(sin|cos|tan|sqrt|log|ln)/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length;
      const arg = parsePrimary();
      const rad = (arg * Math.PI) / 180;
      if (fn === 'sin') return Math.sin(rad);
      if (fn === 'cos') return Math.cos(rad);
      if (fn === 'tan') return Math.tan(rad);
      if (fn === 'sqrt') return Math.sqrt(arg);
      if (fn === 'log') return Math.log10(arg);
      return Math.log(arg);
    }

    const numMatch = s.slice(pos).match(/^(\d+\.?\d*|\.\d+)/);
    if (!numMatch) return NaN;
    pos += numMatch[1].length;
    let val = parseFloat(numMatch[1]);
    if (peek() === '%') {
      pos++;
      val /= 100;
    }
    return val;
  };

  try {
    const result = parseExpr();
    if (pos !== s.length || !Number.isFinite(result)) return null;
    return Math.round(result * 1e9) / 1e9;
  } catch {
    return null;
  }
}

interface QuickCalcWidgetProps {
  open: boolean;
  onClose: () => void;
  onInsertResult: (text: string) => void;
}

export const QuickCalcWidget: React.FC<QuickCalcWidgetProps> = ({ open, onClose, onInsertResult }) => {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);
  const [pos, setPos] = useState({ x: 24, y: 310 });
  const dragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  if (!open) return null;

  const livePreview = evaluateMath(expr);

  const commitEval = () => {
    const val = evaluateMath(expr);
    if (val === null) return;
    const str = String(val);
    setHistory((prev) => [{ expr, res: str }, ...prev].slice(0, 6));
    setExpr(str);
  };

  const append = (tok: string) => setExpr((prev) => prev + tok);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      setPos({
        x: Math.max(8, Math.min(window.innerWidth - 280, dragRef.current.ox + (ev.clientX - dragRef.current.sx))),
        y: Math.max(56, Math.min(window.innerHeight - 360, dragRef.current.oy + (ev.clientY - dragRef.current.sy))),
      });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const sciButtons = [
    { label: 'sin', tok: 'sin(' },
    { label: 'cos', tok: 'cos(' },
    { label: 'tan', tok: 'tan(' },
    { label: '√', tok: 'sqrt(' },
    { label: 'π', tok: 'π' },
    { label: 'x²', tok: '^2' },
    { label: '(', tok: '(' },
    { label: ')', tok: ')' },
  ];

  const mainButtons = [
    '7', '8', '9', '÷',
    '4', '5', '6', '×',
    '1', '2', '3', '−',
    '0', '.', '%', '+',
  ];

  return (
    <div
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-[264px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden select-none"
    >
      {/* Header */}
      <div
        onPointerDown={startDrag}
        style={{ touchAction: 'none' }}
        className="flex items-center justify-between px-3 py-2 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-400" />
          <span>Calculator</span>
          <span className="text-[10px] font-normal text-slate-400">(deg)</span>
        </div>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
          title="Close calculator"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-2.5 space-y-2">
        {/* Display */}
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-right">
          <input
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitEval();
              }
            }}
            placeholder="0"
            className="w-full bg-transparent text-right font-mono text-base font-bold text-slate-900 dark:text-slate-100 focus:outline-none"
          />
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 h-4">
            {livePreview !== null && expr ? `= ${livePreview}` : ''}
          </div>
        </div>

        {/* Scientific Row */}
        <div className="grid grid-cols-4 gap-1">
          {sciButtons.map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => append(b.tok)}
              className="py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-semibold text-blue-700 dark:text-blue-300"
            >
              {b.label}
            </button>
          ))}
        </div>

        {/* Main Keypad */}
        <div className="grid grid-cols-4 gap-1">
          {mainButtons.map((b) => {
            const isOp = ['÷', '×', '−', '+'].includes(b);
            return (
              <button
                key={b}
                type="button"
                onClick={() => append(b)}
                className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                  isOp
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {b}
              </button>
            );
          })}
        </div>

        {/* Bottom Actions */}
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => setExpr('')}
            className="py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100"
          >
            C
          </button>
          <button
            type="button"
            onClick={() => setExpr((prev) => prev.slice(0, -1))}
            className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200"
            title="Backspace"
          >
            <Delete className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={commitEval}
            className="col-span-2 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
          >
            = Evaluate
          </button>
        </div>

        {/* Insert result on page */}
        <button
          type="button"
          disabled={livePreview === null}
          onClick={() => {
            if (livePreview === null) return;
            onInsertResult(`${expr} = ${livePreview}`);
          }}
          className="w-full py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 disabled:opacity-40 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <CornerDownLeft className="w-3.5 h-3.5" />
          Paste Result on Page
        </button>

        {/* Mini History */}
        {history.length > 0 && (
          <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-0.5 max-h-20 overflow-y-auto">
            {history.map((h, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setExpr(h.res)}
                className="w-full flex items-center justify-between text-[10px] font-mono text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 px-1 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span className="truncate">{h.expr}</span>
                <span className="font-bold ml-2 shrink-0">= {h.res}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
