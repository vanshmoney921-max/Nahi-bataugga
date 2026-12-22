import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Radio,
  X,
} from 'lucide-react';
import type { Bookmark, FolioDocument, LaserConfig, PageData, StylusConfig } from '../types/folio';
import { getPage } from '../db/storage';
import { compositePageToCanvas } from '../utils/pdfEngine';
import { LaserOverlay } from './LaserOverlay';

interface PresentationModalProps {
  open: boolean;
  doc: FolioDocument;
  initialPage: number;
  bookmarks: Bookmark[];
  laserConfig: LaserConfig;
  stylusConfig: StylusConfig;
  onClose: () => void;
  onPageChange?: (page: number) => void;
}

export const PresentationModal: React.FC<PresentationModalProps> = ({
  open,
  doc,
  initialPage,
  bookmarks,
  laserConfig,
  stylusConfig,
  onClose,
  onPageChange,
}) => {
  const [slidePage, setSlidePage] = useState(initialPage);
  const [showNotes, setShowNotes] = useState(false);
  const [laserOn, setLaserOn] = useState(false);
  const [pageData, setPageData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const twoFingerRef = useRef(false);

  useEffect(() => {
    if (open) {
      setSlidePage(initialPage);
    }
  }, [open, initialPage]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setSlidePage((p) => {
          const next = Math.min(doc.pageCount, p + 1);
          onPageChange?.(next);
          return next;
        });
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setSlidePage((p) => {
          const next = Math.max(1, p - 1);
          onPageChange?.(next);
          return next;
        });
      } else if (e.key.toLowerCase() === 'l') {
        setLaserOn((v) => !v);
      } else if (e.key.toLowerCase() === 'n') {
        setShowNotes((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, doc.pageCount, onClose, onPageChange]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    getPage(doc.id, slidePage)
      .then(async (p) => {
        if (!active) return;
        setPageData(p);
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rendered = await compositePageToCanvas(doc, p, 1.45);
        if (!active) return;
        canvas.width = rendered.width;
        canvas.height = rendered.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(rendered, 0, 0);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, doc, slidePage]);

  if (!open) return null;

  const pageBm = bookmarks.find((b) => b.pageNumber === slidePage);
  const stickies = pageData?.stickyNotes || [];
  const hasNotes = Boolean(pageBm?.note || pageBm?.label || stickies.length > 0);

  const goTo = (next: number) => {
    const clamped = Math.max(1, Math.min(doc.pageCount, next));
    setSlidePage(clamped);
    onPageChange?.(clamped);
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-950 text-white flex flex-col">
      {/* Main Slide Area */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        <div className="flex-1 flex items-center justify-center p-4 sm:p-8 relative">
          <div className="relative max-w-full max-h-full flex items-center justify-center shadow-2xl rounded-sm overflow-hidden bg-white">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[calc(100vh-112px)] w-auto h-auto block"
            />
            {loading && (
              <div className="absolute inset-0 bg-slate-900/15 flex items-center justify-center text-xs font-medium text-slate-700">
                Rendering slide...
              </div>
            )}
          </div>

          <LaserOverlay
            active={laserOn}
            suspended={false}
            liteMode={false}
            twoFingerRef={twoFingerRef}
            cancelToken={0}
            config={laserConfig}
            stylusConfig={stylusConfig}
          />
        </div>

        {/* Optional Speaker Notes Panel */}
        {showNotes && (
          <aside className="w-72 shrink-0 bg-slate-900 border-l border-slate-800 p-5 overflow-y-auto studio-scroll space-y-4 text-xs">
            <div className="font-semibold text-sm text-white">Speaker Notes</div>
            <div className="text-slate-400 tabular-nums">Page {slidePage} of {doc.pageCount}</div>
            {pageBm && (
              <div className="p-3 rounded-lg bg-slate-800/80 space-y-1">
                <div className="font-semibold text-slate-100">{pageBm.label}</div>
                {pageBm.note && <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">{pageBm.note}</p>}
              </div>
            )}
            {stickies.length > 0 && (
              <div className="space-y-2">
                {stickies.map((sn) => (
                  <div key={sn.id} className="p-3 rounded-lg bg-slate-800 text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {sn.text || '(Empty note)'}
                  </div>
                ))}
              </div>
            )}
            {!hasNotes && (
              <p className="text-slate-500">No bookmark notes or sticky notes on this page.</p>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Controls Bar */}
      <footer className="h-14 shrink-0 bg-slate-900 border-t border-slate-800 px-5 flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-white font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Exit
          </button>
          <span className="text-slate-400 truncate hidden sm:inline">{doc.title}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goTo(slidePage - 1)}
            disabled={slidePage <= 1}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono tabular-nums px-2 text-slate-200">
            {slidePage} / {doc.pageCount}
          </span>
          <button
            type="button"
            onClick={() => goTo(slidePage + 1)}
            disabled={slidePage >= doc.pageCount}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLaserOn((v) => !v)}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap ${
              laserOn ? 'bg-rose-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title="Toggle laser pointer (L)"
          >
            <Radio className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Laser</span>
          </button>
          <button
            type="button"
            onClick={() => setShowNotes((v) => !v)}
            className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap ${
              showNotes ? 'bg-blue-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
            title="Toggle speaker notes (N)"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Notes</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
