import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  Maximize2,
  Move,
  Palette,
  Pencil,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  MIND_MAP_COLORS,
  type MindMapNode,
  type MindMapNodeType,
} from '../types/aiStudio';
import { exportSvgElementToPng } from '../utils/contentSelector';

interface LayoutNode {
  node: MindMapNode;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  depth: number;
  parentId?: string;
  parentPos?: { x: number; y: number };
  hiddenChildCount: number;
}

const CANVAS_W = 1280;
const CANVAS_H = 780;
const CX = CANVAS_W / 2;
const CY = CANVAS_H / 2;

function estimateBox(label: string, depth: number): { w: number; h: number } {
  const maxChars = depth === 0 ? 22 : depth === 1 ? 24 : 26;
  const shown = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
  const charW = depth === 0 ? 8.2 : depth === 1 ? 6.8 : 6.1;
  const w = Math.max(depth === 0 ? 156 : 112, Math.min(220, shown.length * charW + 30));
  const h = depth === 0 ? 54 : depth === 1 ? 36 : 28;
  return { w, h };
}

function layoutMindMap(
  root: MindMapNode,
  collapsed: Set<string>,
  offsets: Record<string, { dx: number; dy: number }>
): LayoutNode[] {
  const out: LayoutNode[] = [];
  const rootBox = estimateBox(root.label, 0);
  const rootOff = offsets[root.id] || { dx: 0, dy: 0 };
  const rx = CX + rootOff.dx;
  const ry = CY + rootOff.dy;

  out.push({
    node: root,
    x: rx,
    y: ry,
    w: rootBox.w,
    h: rootBox.h,
    color: root.color || '#3B1D7A',
    depth: 0,
    hiddenChildCount: collapsed.has(root.id) ? (root.children?.length || 0) : 0,
  });

  if (collapsed.has(root.id)) return out;

  const mainBranches = root.children || [];
  const count = mainBranches.length;

  mainBranches.forEach((branch, bi) => {
    const angle = (bi / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    const dist1 = count <= 4 ? 225 : 248;
    const baseBx = CX + Math.cos(angle) * dist1;
    const baseBy = CY + Math.sin(angle) * (dist1 * 0.78);
    const bOff = offsets[branch.id] || { dx: 0, dy: 0 };
    const bx = baseBx + bOff.dx;
    const by = baseBy + bOff.dy;
    const bColor = branch.color || MIND_MAP_COLORS[bi % MIND_MAP_COLORS.length];
    const bBox = estimateBox(branch.label, 1);
    const bChildren = branch.children || [];
    const bCollapsed = collapsed.has(branch.id);

    out.push({
      node: branch,
      x: bx,
      y: by,
      w: bBox.w,
      h: bBox.h,
      color: bColor,
      depth: 1,
      parentId: root.id,
      parentPos: { x: rx, y: ry },
      hiddenChildCount: bCollapsed ? bChildren.length : 0,
    });

    if (bCollapsed) return;

    const subCount = bChildren.length;
    const spreadAngle = Math.min(Math.PI * 0.72, Math.max(0.45, subCount * 0.24));

    bChildren.forEach((sub, si) => {
      const sAngle =
        subCount === 1
          ? angle
          : angle - spreadAngle / 2 + (si / (subCount - 1)) * spreadAngle;
      const dist2 = 165;
      const sOff = offsets[sub.id] || { dx: 0, dy: 0 };
      const sx = bx + Math.cos(sAngle) * dist2 + sOff.dx;
      const sy = by + Math.sin(sAngle) * (dist2 * 0.74) + sOff.dy;
      const sColor = sub.color || bColor;
      const sBox = estimateBox(sub.label, 2);
      const sChildren = sub.children || [];
      const sCollapsed = collapsed.has(sub.id);

      out.push({
        node: sub,
        x: sx,
        y: sy,
        w: sBox.w,
        h: sBox.h,
        color: sColor,
        depth: 2,
        parentId: branch.id,
        parentPos: { x: bx, y: by },
        hiddenChildCount: sCollapsed ? sChildren.length : 0,
      });

      if (sCollapsed) return;

      const leafCount = sChildren.length;
      sChildren.forEach((leaf, li) => {
        const lSpread = Math.min(0.9, Math.max(0.28, leafCount * 0.22));
        const lAngle =
          leafCount === 1
            ? sAngle
            : sAngle - lSpread / 2 + (li / (leafCount - 1)) * lSpread;
        const lOff = offsets[leaf.id] || { dx: 0, dy: 0 };
        const lx = sx + Math.cos(lAngle) * 128 + lOff.dx;
        const ly = sy + Math.sin(lAngle) * 86 + lOff.dy;
        const lBox = estimateBox(leaf.label, 3);

        out.push({
          node: leaf,
          x: lx,
          y: ly,
          w: lBox.w,
          h: lBox.h,
          color: leaf.color || sColor,
          depth: 3,
          parentId: sub.id,
          parentPos: { x: sx, y: sy },
          hiddenChildCount: 0,
        });
      });
    });
  });

  return out;
}

function updateNodeInTree(
  tree: MindMapNode,
  targetId: string,
  updater: (n: MindMapNode) => MindMapNode
): MindMapNode {
  if (tree.id === targetId) return updater(tree);
  if (!tree.children?.length) return tree;
  return {
    ...tree,
    children: tree.children.map((ch) => updateNodeInTree(ch, targetId, updater)),
  };
}

function deleteNodeFromTree(tree: MindMapNode, targetId: string): MindMapNode {
  if (!tree.children?.length) return tree;
  return {
    ...tree,
    children: tree.children
      .filter((ch) => ch.id !== targetId)
      .map((ch) => deleteNodeFromTree(ch, targetId)),
  };
}

function findNode(tree: MindMapNode, targetId: string): MindMapNode | null {
  if (tree.id === targetId) return tree;
  for (const ch of tree.children || []) {
    const f = findNode(ch, targetId);
    if (f) return f;
  }
  return null;
}

interface InteractiveMindMapProps {
  root: MindMapNode;
  onChangeRoot: (next: MindMapNode) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}

export const InteractiveMindMap: React.FC<InteractiveMindMapProps> = ({
  root,
  onChangeRoot,
  svgRef: externalRef,
}) => {
  const localRef = useRef<SVGSVGElement | null>(null);
  const svgRef = externalRef || localRef;

  const [zoom, setZoom] = useState(0.95);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [offsets, setOffsets] = useState<Record<string, { dx: number; dy: number }>>({});
  const [selectedId, setSelectedId] = useState<string>(root.id);
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelDraft, setLabelDraft] = useState('');
  const [newChildLabel, setNewChildLabel] = useState('');
  const [newChildType, setNewChildType] = useState<MindMapNodeType>('sub');
  const [exportMsg, setExportMsg] = useState('');

  const dragStateRef = useRef<{
    kind: 'node' | 'pan';
    nodeId?: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const layoutNodes = useMemo(
    () => layoutMindMap(root, collapsed, offsets),
    [root, collapsed, offsets]
  );

  const selectedNode = useMemo(
    () => findNode(root, selectedId) || root,
    [root, selectedId]
  );

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).getAttribute('data-role') === 'bg') {
      dragStateRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    }
  };

  const handleNodePointerDown = (e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    setSelectedId(nodeId);
    const cur = offsets[nodeId] || { dx: 0, dy: 0 };
    dragStateRef.current = {
      kind: 'node',
      nodeId,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.dx,
      origY: cur.dy,
    };
    svgRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const ds = dragStateRef.current;
    if (!ds) return;
    if (ds.kind === 'pan') {
      setPan({
        x: ds.origX + (e.clientX - ds.startX),
        y: ds.origY + (e.clientY - ds.startY),
      });
    } else if (ds.kind === 'node' && ds.nodeId) {
      const svg = svgRef.current;
      const scaleX = svg ? (CANVAS_W / Math.max(1, svg.clientWidth)) / zoom : 1;
      const dx = ds.origX + (e.clientX - ds.startX) * scaleX;
      const dy = ds.origY + (e.clientY - ds.startY) * scaleX;
      const id = ds.nodeId;
      setOffsets((prev) => ({ ...prev, [id]: { dx, dy } }));
    }
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleStartEdit = () => {
    setLabelDraft(selectedNode.label);
    setEditingLabel(true);
  };

  const handleSaveEdit = () => {
    const trimmed = labelDraft.trim();
    if (trimmed) {
      onChangeRoot(
        updateNodeInTree(root, selectedNode.id, (n) => ({ ...n, label: trimmed }))
      );
    }
    setEditingLabel(false);
  };

  const handleAddChild = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newChildLabel.trim();
    if (!trimmed) return;
    const newId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const childType: MindMapNodeType = selectedNode.id === root.id ? 'main' : newChildType;
    const childColor =
      selectedNode.id === root.id
        ? MIND_MAP_COLORS[(selectedNode.children?.length || 0) % MIND_MAP_COLORS.length]
        : selectedNode.color || '#7C3AED';

    onChangeRoot(
      updateNodeInTree(root, selectedNode.id, (n) => ({
        ...n,
        children: [
          ...(n.children || []),
          { id: newId, label: trimmed, type: childType, color: childColor, children: [] },
        ],
      }))
    );
    setCollapsed((prev) => {
      const next = new Set(prev);
      next.delete(selectedNode.id);
      return next;
    });
    setNewChildLabel('');
    setSelectedId(newId);
  };

  const handleDeleteSelected = () => {
    if (selectedNode.id === root.id) return;
    onChangeRoot(deleteNodeFromTree(root, selectedNode.id));
    setSelectedId(root.id);
  };

  const handleColorChange = (color: string) => {
    onChangeRoot(
      updateNodeInTree(root, selectedNode.id, (n) => ({ ...n, color }))
    );
  };

  const handleExportPng = async () => {
    if (!svgRef.current) return;
    try {
      setExportMsg('Exporting PNG...');
      await exportSvgElementToPng(
        svgRef.current,
        `${root.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'mind-map'}.png`
      );
      setExportMsg('Exported PNG');
      setTimeout(() => setExportMsg(''), 2000);
    } catch {
      setExportMsg('PNG export failed');
      setTimeout(() => setExportMsg(''), 2500);
    }
  };

  const typeBadge: Record<MindMapNodeType, string> = {
    central: 'Central Topic',
    main: 'Main Branch',
    sub: 'Sub-Branch',
    detail: 'Detail',
    example: 'Example',
    related: 'Related Concept',
  };

  return (
    <div className="space-y-3">
      {/* Top Interactive Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#F5F0FE] dark:bg-[#201835] border border-violet-200/70 dark:border-violet-800/60 text-xs">
        <div className="flex items-center gap-1.5 text-[11px] text-purple-800 dark:text-purple-200">
          <Move className="w-3.5 h-3.5 text-violet-600" />
          <span className="font-medium">Drag nodes to rearrange · Double-click to edit · Drag background to pan</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100))}
            className="p-1.5 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200/70 dark:border-violet-700 hover:bg-violet-50 text-purple-900 dark:text-purple-100"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] w-11 text-center tabular-nums text-purple-900 dark:text-purple-100">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Math.round((z + 0.15) * 100) / 100))}
            className="p-1.5 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200/70 dark:border-violet-700 hover:bg-violet-50 text-purple-900 dark:text-purple-100"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(0.95);
              setPan({ x: 0, y: 0 });
              setOffsets({});
            }}
            className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200/70 dark:border-violet-700 hover:bg-violet-50 text-[11px] font-medium flex items-center gap-1 text-purple-900 dark:text-purple-100"
            title="Reset layout & zoom"
          >
            <Maximize2 className="w-3 h-3" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-purple-600 text-white text-[11px] font-semibold flex items-center gap-1 hover:from-violet-700 hover:to-purple-700"
          >
            <Download className="w-3 h-3" />
            {exportMsg || 'Export PNG'}
          </button>
        </div>
      </div>

      {/* SVG Mind Map Canvas */}
      <div
        className="rounded-2xl border border-violet-200/80 dark:border-violet-800/70 bg-gradient-to-br from-[#FBF9FF] via-white to-[#F2ECFD] dark:from-[#1A132C] dark:via-[#150F24] dark:to-[#1E1633] overflow-hidden relative shadow-inner"
        style={{ height: '450px' }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom((z) => Math.max(0.4, Math.min(2.2, z - e.deltaY * 0.0015)));
          }
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Subtle dot grid background */}
          <defs>
            <pattern id="mm-dot-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.2" fill="#DDD2F5" opacity="0.6" />
            </pattern>
          </defs>
          <rect data-role="bg" width={CANVAS_W} height={CANVAS_H} fill="url(#mm-dot-grid)" />

          <g transform={`translate(${pan.x}, ${pan.y}) translate(${CX}, ${CY}) scale(${zoom}) translate(${-CX}, ${-CY})`}>
            {/* Smooth curved connectors */}
            {layoutNodes
              .filter((ln) => ln.parentPos)
              .map((ln) => {
                const p = ln.parentPos!;
                const midX = (p.x + ln.x) / 2;
                const cY = p.y + (ln.y - p.y) * 0.25;
                return (
                  <path
                    key={`edge_${ln.node.id}`}
                    d={`M ${p.x} ${p.y} Q ${midX} ${cY} ${ln.x} ${ln.y}`}
                    fill="none"
                    stroke={ln.color}
                    strokeWidth={ln.depth === 1 ? 3 : ln.depth === 2 ? 1.8 : 1.2}
                    strokeOpacity={ln.depth === 1 ? 0.6 : 0.45}
                    strokeLinecap="round"
                  />
                );
              })}

            {/* Interactive Nodes */}
            {layoutNodes.map((ln) => {
              const isSelected = ln.node.id === selectedNode.id;
              const isRoot = ln.depth === 0;
              const isMain = ln.depth === 1;
              const hasChildren = (ln.node.children?.length || 0) > 0;
              const maxChars = isRoot ? 22 : isMain ? 23 : 25;
              const display =
                ln.node.label.length > maxChars
                  ? `${ln.node.label.slice(0, maxChars - 1)}…`
                  : ln.node.label;

              return (
                <g
                  key={ln.node.id}
                  transform={`translate(${ln.x}, ${ln.y})`}
                  className="cursor-move"
                  onPointerDown={(e) => handleNodePointerDown(e, ln.node.id)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(ln.node.id);
                    setLabelDraft(ln.node.label);
                    setEditingLabel(true);
                  }}
                >
                  {/* Selection glow */}
                  {isSelected && (
                    <rect
                      x={-ln.w / 2 - 4}
                      y={-ln.h / 2 - 4}
                      width={ln.w + 8}
                      height={ln.h + 8}
                      rx={isRoot ? 18 : isMain ? 14 : 11}
                      fill="none"
                      stroke="#7C3AED"
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                    />
                  )}

                  {/* Node Body */}
                  <rect
                    x={-ln.w / 2}
                    y={-ln.h / 2}
                    width={ln.w}
                    height={ln.h}
                    rx={isRoot ? 15 : isMain ? 11 : 8}
                    fill={isRoot || isMain ? ln.color : '#FFFFFF'}
                    stroke={ln.color}
                    strokeWidth={isRoot ? 0 : isMain ? 0 : 1.5}
                    strokeOpacity={isRoot || isMain ? 0 : 0.55}
                    style={{
                      filter: isRoot
                        ? 'drop-shadow(0 8px 18px rgba(59, 29, 122, 0.28))'
                        : isMain
                        ? 'drop-shadow(0 4px 10px rgba(124, 58, 237, 0.18))'
                        : 'drop-shadow(0 2px 6px rgba(124, 58, 237, 0.08))',
                    }}
                  />

                  {/* Text */}
                  <text
                    x={0}
                    y={isRoot ? 4.5 : 3.5}
                    textAnchor="middle"
                    fill={isRoot || isMain ? '#FFFFFF' : '#24193D'}
                    fontSize={isRoot ? 13 : isMain ? 11 : 9.5}
                    fontWeight={isRoot ? 700 : isMain ? 600 : 500}
                    fontFamily="Inter, system-ui, sans-serif"
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {display}
                  </text>

                  {/* Expand / Collapse Badge */}
                  {hasChildren && (
                    <g
                      transform={`translate(${ln.w / 2 - 2}, ${-ln.h / 2 + 2})`}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        toggleCollapse(ln.node.id);
                      }}
                    >
                      <circle r={9} fill="#FFFFFF" stroke={ln.color} strokeWidth={1.6} />
                      <text
                        x={0}
                        y={3.2}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={700}
                        fill={ln.color}
                        style={{ pointerEvents: 'none' }}
                      >
                        {collapsed.has(ln.node.id) ? `+${ln.hiddenChildCount}` : '−'}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Selected Node Inspector & Editor Bar */}
      <div className="p-3.5 rounded-2xl bg-[#FAF8FE] dark:bg-[#1E1632] border border-violet-200/70 dark:border-violet-800/60 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: selectedNode.color || '#7C3AED' }}
            />
            <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 px-2 py-0.5 rounded-full bg-violet-100 dark:bg-violet-900/60 shrink-0">
              {typeBadge[selectedNode.type] || 'Branch'}
            </span>
            {editingLabel ? (
              <div className="flex items-center gap-1.5">
                <input
                  autoFocus
                  type="text"
                  value={labelDraft}
                  onChange={(e) => setLabelDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveEdit();
                    if (e.key === 'Escape') setEditingLabel(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-300 dark:border-violet-600 text-xs outline-none w-56"
                />
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="px-2.5 py-1 rounded-lg bg-violet-600 text-white text-[11px] font-semibold"
                >
                  Save
                </button>
              </div>
            ) : (
              <span className="font-semibold text-[#1E1633] dark:text-white truncate">
                {selectedNode.label}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {(selectedNode.children?.length || 0) > 0 && (
              <button
                type="button"
                onClick={() => toggleCollapse(selectedNode.id)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200 dark:border-violet-700 text-[11px] font-medium flex items-center gap-1 text-purple-900 dark:text-purple-100"
              >
                {collapsed.has(selectedNode.id) ? (
                  <>
                    <ChevronRight className="w-3 h-3" /> Expand
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3 h-3" /> Collapse
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={handleStartEdit}
              className="px-2 py-1 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200 dark:border-violet-700 text-[11px] font-medium flex items-center gap-1 text-purple-900 dark:text-purple-100"
            >
              <Pencil className="w-3 h-3" /> Edit
            </button>
            {selectedNode.id !== root.id && (
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-medium flex items-center gap-1"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            )}
          </div>
        </div>

        {selectedNode.note && (
          <p className="text-[11px] text-purple-900/75 dark:text-purple-200/75 bg-white/80 dark:bg-[#171127] px-3 py-1.5 rounded-xl border border-violet-100 dark:border-violet-900/50">
            {selectedNode.note}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* Add Child Branch Form */}
          <form onSubmit={handleAddChild} className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={newChildLabel}
              onChange={(e) => setNewChildLabel(e.target.value)}
              placeholder={`Add branch under "${selectedNode.label.slice(0, 18)}"...`}
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200 dark:border-violet-700 text-[11px] w-52 outline-none focus:ring-2 focus:ring-violet-400/40"
            />
            {selectedNode.id !== root.id && (
              <select
                value={newChildType}
                onChange={(e) => setNewChildType(e.target.value as MindMapNodeType)}
                className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#2B2046] border border-violet-200 dark:border-violet-700 text-[11px]"
              >
                <option value="sub">Sub-Branch</option>
                <option value="detail">Detail</option>
                <option value="example">Example</option>
                <option value="related">Related</option>
              </select>
            )}
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add Branch
            </button>
          </form>

          {/* Color Palette Switcher */}
          <div className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-purple-500" />
            {MIND_MAP_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleColorChange(c)}
                style={{ backgroundColor: c }}
                className={`w-4.5 h-4.5 rounded-full transition-transform ${
                  selectedNode.color === c ? 'ring-2 ring-offset-1 ring-purple-700 scale-110' : 'hover:scale-110'
                }`}
                aria-label={`Set color ${c}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
