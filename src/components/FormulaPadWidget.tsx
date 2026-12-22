import React, { useState } from 'react';
import { Check, Copy, CornerDownLeft, Sigma, Trash2, X } from 'lucide-react';

interface FormulaPadWidgetProps {
  open: boolean;
  onClose: () => void;
  onInsertText: (text: string) => void;
}

const SYMBOL_GROUPS: Array<{ label: string; items: string[] }> = [
  {
    label: 'Greek',
    items: ['α', 'β', 'γ', 'δ', 'Δ', 'ε', 'θ', 'λ', 'μ', 'π', 'ρ', 'σ', 'Σ', 'τ', 'φ', 'ω', 'Ω'],
  },
  {
    label: 'Math & Logic',
    items: ['±', '×', '÷', '≈', '≠', '≤', '≥', '∞', '√', '∛', '∫', '∬', '∮', '∂', '∇', '∑', '∏', '°', '∠', '⊥', '∥'],
  },
  {
    label: 'Sets & Arrows',
    items: ['∈', '∉', '⊂', '∪', '∩', '∀', '∃', '∴', '∵', '→', '←', '↔', '⇒', '⇔', '⇌', '↑', '↓'],
  },
  {
    label: 'Sub / Super',
    items: ['⁰', '¹', '²', '³', '⁴', 'ⁿ', '⁻', '₀', '₁', '₂', '₃', '₄', 'ᵢ', 'ⱼ', 'ₙ', '½', '⅓', '¼'],
  },
];

const TEMPLATES: Array<{ label: string; expr: string; field: string }> = [
  { label: 'Quadratic Formula', expr: 'x = (-b ± √(b² - 4ac)) / (2a)', field: 'Algebra' },
  { label: 'Pythagorean', expr: 'a² + b² = c²', field: 'Geometry' },
  { label: 'Power Rule', expr: 'd/dx (xⁿ) = n·xⁿ⁻¹', field: 'Calculus' },
  { label: 'Integration by Parts', expr: '∫ u dv = uv - ∫ v du', field: 'Calculus' },
  { label: 'Euler Identity', expr: 'e^(iπ) + 1 = 0', field: 'Math' },
  { label: 'Normal Distribution', expr: 'f(x) = (1 / (σ√(2π))) · e^(-½((x-μ)/σ)²)', field: 'Stats' },
  { label: 'Bayes Theorem', expr: 'P(A|B) = P(B|A)·P(A) / P(B)', field: 'Stats' },
  { label: 'Ideal Gas Law', expr: 'PV = nRT', field: 'Chem' },
  { label: 'Henderson–Hasselbalch', expr: 'pH = pKₐ + log([A⁻]/[HA])', field: 'Chem' },
  { label: 'Newton 2nd Law', expr: 'F = m·a', field: 'Physics' },
  { label: 'Kinetic Energy', expr: 'K = ½mv²', field: 'Physics' },
  { label: 'Ohm’s Law', expr: 'V = I·R', field: 'Physics' },
  { label: 'Energy–Mass', expr: 'E = mc²', field: 'Physics' },
  { label: 'Water & CO₂', expr: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂', field: 'Bio' },
];

export const FormulaPadWidget: React.FC<FormulaPadWidgetProps> = ({
  open,
  onClose,
  onInsertText,
}) => {
  const [tab, setTab] = useState<'symbols' | 'templates'>('symbols');
  const [expr, setExpr] = useState('');
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const append = (s: string) => setExpr((prev) => prev + s);

  const handleCopy = () => {
    if (!expr.trim()) return;
    navigator.clipboard?.writeText(expr).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleInsert = () => {
    if (!expr.trim()) return;
    onInsertText(expr.trim());
    setExpr('');
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="fixed bottom-16 right-4 z-[85] w-[320px] sm:w-[360px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
          <Sigma className="w-4 h-4 text-indigo-600" />
          <span>Equation &amp; Symbol Pad</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Expression builder input */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2 bg-slate-50/70 dark:bg-slate-800/40">
        <textarea
          rows={2}
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder="Tap symbols or templates below to build an equation..."
          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[13px] text-slate-900 dark:text-slate-100 outline-none focus:border-indigo-500 resize-none"
        />
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => setExpr('')}
            disabled={!expr}
            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 disabled:opacity-40"
            title="Clear"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              disabled={!expr.trim()}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleInsert}
              disabled={!expr.trim()}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold flex items-center gap-1 disabled:opacity-40"
            >
              <CornerDownLeft className="w-3.5 h-3.5" />
              Insert on Page
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('symbols')}
          className={`py-2 border-b-2 transition-colors ${
            tab === 'symbols'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Symbols &amp; Scripts
        </button>
        <button
          type="button"
          onClick={() => setTab('templates')}
          className={`py-2 border-b-2 transition-colors ${
            tab === 'templates'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Formula Templates
        </button>
      </div>

      <div className="p-3 max-h-60 overflow-y-auto studio-scroll space-y-3">
        {tab === 'symbols' ? (
          SYMBOL_GROUPS.map((grp) => (
            <div key={grp.label} className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {grp.label}
              </div>
              <div className="flex flex-wrap gap-1">
                {grp.items.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => append(sym)}
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:border-indigo-300 font-mono text-sm text-slate-900 dark:text-slate-100 flex items-center justify-center transition-colors"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>
          ))
        ) : (
          <div className="space-y-1.5">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => setExpr((prev) => (prev ? `${prev}\n${tpl.expr}` : tpl.expr))}
                className="w-full text-left px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 hover:border-indigo-300 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 text-[11px]">
                    {tpl.label}
                  </span>
                  <span className="text-[10px] text-slate-400">{tpl.field}</span>
                </div>
                <div className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300 mt-0.5 truncate">
                  {tpl.expr}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
