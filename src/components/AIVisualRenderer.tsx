import React from 'react';
import { AlertTriangle, Download, Sparkles } from 'lucide-react';
import {
  MIND_MAP_COLORS,
  type AITransformResult,
  type VisualType,
} from '../types/aiStudio';
import { exportSvgElementToPng } from '../utils/contentSelector';

interface AIVisualRendererProps {
  result: AITransformResult;
  visualType: VisualType;
  onSelectVisual?: (v: VisualType) => void;
  chartSvgRef?: React.RefObject<SVGSVGElement | null>;
}

const isNumericChart = (v: VisualType) => v === 'bar' || v === 'pie' || v === 'line';

export const AIVisualRenderer: React.FC<AIVisualRendererProps> = ({
  result,
  visualType,
  onSelectVisual,
  chartSvgRef,
}) => {
  const { chartAnalysis, summary, mindMap } = result;
  const hasNumbers =
    chartAnalysis.hasNumericData && chartAnalysis.numericSeries.length > 0;

  // Enforce strict numerical integrity: never invent data for Bar/Pie/Line!
  const effectiveVisual: VisualType =
    isNumericChart(visualType) && !hasNumbers
      ? chartAnalysis.recommendedVisual && !isNumericChart(chartAnalysis.recommendedVisual)
        ? chartAnalysis.recommendedVisual
        : 'flowchart'
      : visualType;

  const handleDownloadSvg = async () => {
    if (!chartSvgRef?.current) return;
    await exportSvgElementToPng(
      chartSvgRef.current,
      `${summary.mainTopic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${effectiveVisual}.png`
    );
  };

  return (
    <div className="space-y-4">
      {/* Numeric Data Advisory Banner */}
      {isNumericChart(visualType) && !hasNumbers && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">
              No numerical data found in the selected content — showing a {effectiveVisual.replace('-', ' ')} instead.
            </div>
            <p className="text-[11px] opacity-90">
              {chartAnalysis.numericEvidence || 'The selected notes do not contain quantitative values.'}{' '}
              {chartAnalysis.suggestionReason}
            </p>
            {onSelectVisual && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(['mindmap', 'concept-map', 'flowchart', 'comparison', 'timeline'] as VisualType[]).map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => onSelectVisual(alt)}
                    className="px-2 py-0.5 rounded-lg bg-white/90 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold capitalize hover:bg-amber-100"
                  >
                    Switch to {alt.replace('-', ' ')}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Visual Mode Switcher & Export Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs">
          <Sparkles className="w-3.5 h-3.5 text-violet-600" />
          <span className="font-semibold text-[#21153B] dark:text-white">
            {chartAnalysis.chartTitle || summary.mainTopic}
          </span>
          {hasNumbers && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
              Real numeric data verified
            </span>
          )}
        </div>
        {chartSvgRef && (effectiveVisual === 'bar' || effectiveVisual === 'pie' || effectiveVisual === 'line' || effectiveVisual === 'flowchart' || effectiveVisual === 'concept-map' || effectiveVisual === 'hierarchical') && (
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-950/60 border border-violet-200 dark:border-violet-800 text-violet-700 dark:text-violet-200 text-[11px] font-semibold flex items-center gap-1 hover:bg-violet-100"
          >
            <Download className="w-3 h-3" /> Export Diagram PNG
          </button>
        )}
      </div>

      {/* BAR CHART (Real Numbers Only) */}
      {effectiveVisual === 'bar' && hasNumbers && (() => {
        const series = chartAnalysis.numericSeries;
        const maxVal = Math.max(...series.map((s) => Math.abs(s.value)), 1);
        const W = 780;
        const H = 360;
        const padL = 62;
        const padR = 24;
        const padT = 36;
        const padB = 76;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const barW = Math.min(64, (plotW / Math.max(1, series.length)) * 0.62);

        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-white dark:bg-[#1A132C] p-3 overflow-x-auto">
            <svg ref={chartSvgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[520px] h-[340px]">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gy = padT + plotH - t * plotH;
                return (
                  <g key={t}>
                    <line x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="#E9E2FA" strokeWidth={1} />
                    <text x={padL - 8} y={gy + 4} textAnchor="end" fontSize={10} fill="#6B5D8E">
                      {Math.round(maxVal * t * 10) / 10}
                    </text>
                  </g>
                );
              })}
              {series.map((item, i) => {
                const slot = plotW / Math.max(1, series.length);
                const x = padL + i * slot + (slot - barW) / 2;
                const bh = (Math.abs(item.value) / maxVal) * plotH;
                const y = padT + plotH - bh;
                const col = MIND_MAP_COLORS[i % MIND_MAP_COLORS.length];
                return (
                  <g key={`${item.label}_${i}`}>
                    <rect x={x} y={y} width={barW} height={Math.max(2, bh)} rx={8} fill={col} />
                    <text x={x + barW / 2} y={y - 7} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#2A1D47">
                      {item.value}{item.unit ? ` ${item.unit}` : ''}
                    </text>
                    <text x={x + barW / 2} y={padT + plotH + 18} textAnchor="middle" fontSize={10} fill="#4B3D6B">
                      {item.label.length > 14 ? `${item.label.slice(0, 13)}…` : item.label}
                    </text>
                  </g>
                );
              })}
              <text x={W / 2} y={H - 12} textAnchor="middle" fontSize={11} fontWeight={600} fill="#5C4D82">
                {chartAnalysis.xAxisLabel || 'Category'}
              </text>
            </svg>
          </div>
        );
      })()}

      {/* PIE CHART (Real Numbers Only) */}
      {effectiveVisual === 'pie' && hasNumbers && (() => {
        const series = chartAnalysis.numericSeries.filter((s) => s.value > 0);
        const total = series.reduce((sum, s) => sum + s.value, 0) || 1;
        let acc = -Math.PI / 2;
        const cx = 200;
        const cy = 175;
        const r = 122;

        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-white dark:bg-[#1A132C] p-4 overflow-x-auto">
            <svg ref={chartSvgRef} viewBox="0 0 680 350" className="w-full min-w-[480px] h-[330px]">
              {series.map((s, i) => {
                const frac = s.value / total;
                const angle = frac * Math.PI * 2;
                const x1 = cx + Math.cos(acc) * r;
                const y1 = cy + Math.sin(acc) * r;
                const end = acc + angle;
                const x2 = cx + Math.cos(end) * r;
                const y2 = cy + Math.sin(end) * r;
                const large = angle > Math.PI ? 1 : 0;
                const d =
                  series.length === 1
                    ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
                    : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
                acc = end;
                const col = MIND_MAP_COLORS[i % MIND_MAP_COLORS.length];
                return <path key={i} d={d} fill={col} stroke="#FFFFFF" strokeWidth={2.5} />;
              })}
              <circle cx={cx} cy={cy} r={54} fill="#FFFFFF" />
              <text x={cx} y={cy - 2} textAnchor="middle" fontSize={11} fill="#6B5D8E" fontWeight={600}>
                Total
              </text>
              <text x={cx} y={cy + 16} textAnchor="middle" fontSize={15} fill="#2A1D47" fontWeight={700}>
                {Math.round(total * 100) / 100}
              </text>
              {series.map((s, i) => {
                const ly = 56 + i * 28;
                const col = MIND_MAP_COLORS[i % MIND_MAP_COLORS.length];
                const pct = Math.round((s.value / total) * 100);
                return (
                  <g key={`leg_${i}`} transform={`translate(370, ${ly})`}>
                    <rect x={0} y={-10} width={14} height={14} rx={4} fill={col} />
                    <text x={22} y={1} fontSize={11.5} fill="#2A1D47" fontWeight={600}>
                      {s.label.slice(0, 22)}
                    </text>
                    <text x={240} y={1} textAnchor="end" fontSize={11} fill="#6B5D8E" fontWeight={600}>
                      {s.value}{s.unit ? ` ${s.unit}` : ''} ({pct}%)
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })()}

      {/* LINE GRAPH (Real Numbers Only) */}
      {effectiveVisual === 'line' && hasNumbers && (() => {
        const series = chartAnalysis.numericSeries;
        const maxVal = Math.max(...series.map((s) => s.value), 1);
        const minVal = Math.min(...series.map((s) => s.value), 0);
        const span = Math.max(1, maxVal - minVal);
        const W = 780;
        const H = 350;
        const padL = 62;
        const padR = 32;
        const padT = 36;
        const padB = 64;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const pts = series.map((s, i) => ({
          ...s,
          x: padL + (series.length === 1 ? plotW / 2 : (i / (series.length - 1)) * plotW),
          y: padT + plotH - ((s.value - minVal) / span) * plotH,
        }));

        const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
        const areaD = `${pathD} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`;

        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-white dark:bg-[#1A132C] p-3 overflow-x-auto">
            <svg ref={chartSvgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[520px] h-[330px]">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const gy = padT + plotH - t * plotH;
                const val = minVal + t * span;
                return (
                  <g key={t}>
                    <line x1={padL} y1={gy} x2={W - padR} y2={gy} stroke="#E9E2FA" strokeWidth={1} />
                    <text x={padL - 8} y={gy + 4} textAnchor="end" fontSize={10} fill="#6B5D8E">
                      {Math.round(val * 10) / 10}
                    </text>
                  </g>
                );
              })}
              <path d={areaD} fill="#7C3AED" fillOpacity={0.12} />
              <path d={pathD} fill="none" stroke="#7C3AED" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              {pts.map((p, i) => (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r={5.5} fill="#FFFFFF" stroke="#7C3AED" strokeWidth={2.5} />
                  <text x={p.x} y={p.y - 12} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#2A1D47">
                    {p.value}{p.unit ? ` ${p.unit}` : ''}
                  </text>
                  <text x={p.x} y={padT + plotH + 20} textAnchor="middle" fontSize={10} fill="#4B3D6B">
                    {p.label.length > 12 ? `${p.label.slice(0, 11)}…` : p.label}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        );
      })()}

      {/* FLOWCHART */}
      {effectiveVisual === 'flowchart' && (() => {
        const steps = chartAnalysis.flowchartSteps.length
          ? chartAnalysis.flowchartSteps
          : summary.importantHeadings.slice(0, 6).map((h, i, arr) => ({
              id: `fs_${i}`,
              title: h,
              detail: summary.supportingPoints[i] || '',
              kind: (i === 0 ? 'start' : i === arr.length - 1 ? 'end' : 'step') as 'start' | 'step' | 'end',
            }));
        const W = 740;
        const rowH = 92;
        const H = Math.max(240, steps.length * rowH + 40);

        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] to-[#F3ECFD] dark:from-[#1A132C] dark:to-[#150F24] p-3 overflow-auto max-h-[460px]">
            <svg ref={chartSvgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[460px]">
              <defs>
                <marker id="fc-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M 0 0 L 8 4 L 0 8 z" fill="#7C3AED" />
                </marker>
              </defs>
              {steps.map((st, i) => {
                const y = 26 + i * rowH;
                const cx = W / 2;
                const isStartEnd = st.kind === 'start' || st.kind === 'end';
                const isDecision = st.kind === 'decision';
                const fill = isStartEnd ? '#6D28D9' : isDecision ? '#EDE9FE' : '#FFFFFF';
                const textFill = isStartEnd ? '#FFFFFF' : '#24193D';
                return (
                  <g key={st.id || i}>
                    {i < steps.length - 1 && (
                      <line
                        x1={cx}
                        y1={y + 60}
                        x2={cx}
                        y2={y + rowH - 2}
                        stroke="#7C3AED"
                        strokeWidth={2}
                        markerEnd="url(#fc-arrow)"
                      />
                    )}
                    <rect
                      x={cx - 210}
                      y={y}
                      width={420}
                      height={58}
                      rx={isStartEnd ? 29 : isDecision ? 6 : 14}
                      fill={fill}
                      stroke={isDecision ? '#7C3AED' : '#C4B5FD'}
                      strokeWidth={isDecision ? 2 : 1.5}
                      strokeDasharray={isDecision ? '5 3' : undefined}
                    />
                    <text x={cx} y={y + (st.detail ? 23 : 33)} textAnchor="middle" fontSize={12} fontWeight={700} fill={textFill}>
                      {st.title.slice(0, 48)}
                    </text>
                    {st.detail && (
                      <text x={cx} y={y + 42} textAnchor="middle" fontSize={10} fill={isStartEnd ? '#EDE9FE' : '#6B5D8E'}>
                        {st.detail.slice(0, 62)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })()}

      {/* CONCEPT MAP */}
      {effectiveVisual === 'concept-map' && (() => {
        const concepts = summary.keyConcepts.slice(0, 8);
        const rels = summary.relationships;
        const W = 780;
        const H = 440;
        const cx = W / 2;
        const cy = H / 2;
        const pos = new Map<string, { x: number; y: number }>();

        concepts.forEach((c, i) => {
          const ang = (i / Math.max(1, concepts.length)) * Math.PI * 2 - Math.PI / 2;
          pos.set(c.term.toLowerCase(), {
            x: cx + Math.cos(ang) * 240,
            y: cy + Math.sin(ang) * 145,
          });
        });

        const lookupPos = (term: string) => {
          const low = term.toLowerCase();
          if (pos.has(low)) return pos.get(low)!;
          for (const [k, v] of pos.entries()) {
            if (k.includes(low) || low.includes(k)) return v;
          }
          return null;
        };

        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] to-[#F1EBFC] dark:from-[#1A132C] dark:to-[#150F24] p-3 overflow-x-auto">
            <svg ref={chartSvgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[520px] h-[400px]">
              {/* Concept spokes from central topic */}
              {concepts.map((c, i) => {
                const p = pos.get(c.term.toLowerCase())!;
                return (
                  <line key={`c_${i}`} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#C4B5FD" strokeWidth={1.6} />
                );
              })}
              {/* Cross-concept relationship edges */}
              {rels.slice(0, 8).map((r, i) => {
                const a = lookupPos(r.from);
                const b = lookupPos(r.to);
                if (!a || !b) return null;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return (
                  <g key={`rel_${i}`}>
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#7C3AED" strokeWidth={1.5} strokeDasharray="4 3" strokeOpacity={0.7} />
                    <rect x={mx - 42} y={my - 9} width={84} height={18} rx={9} fill="#FFFFFF" stroke="#C4B5FD" />
                    <text x={mx} y={my + 3} textAnchor="middle" fontSize={8.5} fill="#5B21B6" fontWeight={600}>
                      {r.label.slice(0, 14)}
                    </text>
                  </g>
                );
              })}
              {/* Central Topic */}
              <ellipse cx={cx} cy={cy} rx={96} ry={34} fill="#3B1D7A" />
              <text x={cx} y={cy + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#FFFFFF">
                {summary.mainTopic.slice(0, 22)}
              </text>
              {/* Concept Nodes */}
              {concepts.map((c, i) => {
                const p = pos.get(c.term.toLowerCase())!;
                const col = MIND_MAP_COLORS[i % MIND_MAP_COLORS.length];
                return (
                  <g key={`n_${i}`}>
                    <rect x={p.x - 76} y={p.y - 20} width={152} height={40} rx={12} fill="#FFFFFF" stroke={col} strokeWidth={2} />
                    <text x={p.x} y={p.y + 4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#24193D">
                      {c.term.slice(0, 20)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })()}

      {/* HIERARCHICAL DIAGRAM */}
      {effectiveVisual === 'hierarchical' && (() => {
        const branches = (mindMap.children || []).slice(0, 5);
        const W = 820;
        const H = 380;
        return (
          <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] to-[#F3ECFD] dark:from-[#1A132C] dark:to-[#150F24] p-3 overflow-x-auto">
            <svg ref={chartSvgRef} viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[540px] h-[360px]">
              {/* Root */}
              <rect x={W / 2 - 120} y={24} width={240} height={46} rx={14} fill="#3B1D7A" />
              <text x={W / 2} y={51} textAnchor="middle" fontSize={12.5} fontWeight={700} fill="#FFFFFF">
                {mindMap.label.slice(0, 28)}
              </text>
              {branches.map((br, i) => {
                const slot = (W - 40) / Math.max(1, branches.length);
                const bx = 20 + i * slot + slot / 2;
                const by = 132;
                const col = br.color || MIND_MAP_COLORS[i % MIND_MAP_COLORS.length];
                return (
                  <g key={br.id}>
                    <path d={`M ${W / 2} 70 L ${W / 2} 100 L ${bx} 100 L ${bx} ${by}`} fill="none" stroke={col} strokeWidth={2} />
                    <rect x={bx - slot * 0.43} y={by} width={slot * 0.86} height={38} rx={10} fill={col} />
                    <text x={bx} y={by + 23} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">
                      {br.label.slice(0, 18)}
                    </text>
                    {(br.children || []).slice(0, 4).map((sub, si) => {
                      const sy = 205 + si * 40;
                      return (
                        <g key={sub.id}>
                          <line x1={bx} y1={si === 0 ? by + 38 : sy - 10} x2={bx} y2={sy} stroke={col} strokeWidth={1.4} strokeOpacity={0.55} />
                          <rect x={bx - slot * 0.41} y={sy} width={slot * 0.82} height={30} rx={8} fill="#FFFFFF" stroke={col} strokeOpacity={0.45} />
                          <text x={bx} y={sy + 19} textAnchor="middle" fontSize={9.2} fontWeight={500} fill="#24193D">
                            {sub.label.slice(0, 19)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })()}

      {/* TIMELINE */}
      {effectiveVisual === 'timeline' && (
        <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] to-[#F3ECFD] dark:from-[#1A132C] dark:to-[#150F24] p-5 space-y-4">
          <div className="relative pl-6 space-y-4 before:absolute before:left-[9px] before:top-2 before:bottom-2 before:w-0.5 before:bg-violet-300 dark:before:bg-violet-700">
            {(chartAnalysis.timelineEvents.length
              ? chartAnalysis.timelineEvents
              : summary.importantHeadings.map((h, i) => ({
                  marker: `Step ${i + 1}`,
                  title: h,
                  detail: summary.supportingPoints[i] || '',
                }))
            ).map((ev, i) => (
              <div key={i} className="relative">
                <span className="absolute -left-6 top-1.5 w-4 h-4 rounded-full bg-gradient-to-br from-violet-600 to-purple-600 ring-4 ring-violet-100 dark:ring-violet-950" />
                <div className="p-3.5 rounded-xl bg-white dark:bg-[#221938] border border-violet-100 dark:border-violet-800/60 shadow-sm">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-300">
                    {ev.marker}
                  </div>
                  <div className="text-sm font-bold text-[#1E1633] dark:text-white mt-0.5">
                    {ev.title}
                  </div>
                  {ev.detail && (
                    <p className="text-xs text-[#5B4D7C] dark:text-[#C9BFE4] mt-1">{ev.detail}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* COMPARISON CHART */}
      {effectiveVisual === 'comparison' && (
        <div className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-white dark:bg-[#1A132C] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-gradient-to-r from-violet-600 to-purple-600 text-white">
                  <th className="px-4 py-3 font-semibold">Aspect</th>
                  <th className="px-4 py-3 font-semibold">{chartAnalysis.comparisonHeaders?.[0] || 'Concept / Option A'}</th>
                  <th className="px-4 py-3 font-semibold">{chartAnalysis.comparisonHeaders?.[1] || 'Concept / Option B'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-100 dark:divide-violet-900/50">
                {(chartAnalysis.comparisonRows.length
                  ? chartAnalysis.comparisonRows
                  : summary.keyConcepts.slice(0, 6).map((c) => ({
                      aspect: c.term,
                      itemA: c.definition,
                      itemB: c.detail || 'See summary details',
                    }))
                ).map((row, i) => (
                  <tr key={i} className="hover:bg-violet-50/50 dark:hover:bg-violet-950/30">
                    <td className="px-4 py-3 font-semibold text-purple-900 dark:text-purple-100">{row.aspect}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-purple-100/80">{row.itemA}</td>
                    <td className="px-4 py-3 text-slate-700 dark:text-purple-100/80">{row.itemB}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* INFOGRAPHIC */}
      {effectiveVisual === 'infographic' && (
        <div className="rounded-3xl border border-violet-200 dark:border-violet-800 bg-gradient-to-br from-[#F4EEFF] via-white to-[#EFE7FC] dark:from-[#211738] dark:via-[#171127] dark:to-[#241A3B] p-5 sm:p-6 space-y-5 shadow-md">
          <div className="text-center space-y-1.5 border-b border-violet-200/70 dark:border-violet-800/60 pb-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-violet-600 dark:text-violet-300">
              Visual Study Infographic
            </div>
            <h3 className="text-xl font-bold text-[#21153B] dark:text-white">{summary.mainTopic}</h3>
            <p className="text-xs text-[#5B4D7C] dark:text-[#C5B8E3] max-w-2xl mx-auto leading-relaxed">
              {summary.overallSummary}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(chartAnalysis.infographicBlocks.length
              ? chartAnalysis.infographicBlocks
              : summary.keyTakeaways.slice(0, 6).map((t, i) => ({
                  number: `0${i + 1}`,
                  heading: summary.importantHeadings[i] || `Point ${i + 1}`,
                  body: t,
                }))
            ).map((blk, i) => (
              <div
                key={i}
                className="p-4 rounded-2xl bg-white/90 dark:bg-[#1E1632] border border-violet-200/70 dark:border-violet-800/60 space-y-1.5 shadow-sm"
              >
                <div className="text-xl font-extrabold bg-gradient-to-r from-violet-600 to-purple-600 bg-clip-text text-transparent font-mono">
                  {blk.number}
                </div>
                <div className="text-xs font-bold text-[#21153B] dark:text-white">{blk.heading}</div>
                <p className="text-[11px] text-[#5B4D7C] dark:text-[#C5B8E3] leading-relaxed">{blk.body}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
