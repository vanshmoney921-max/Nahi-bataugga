import { useEffect, useState } from 'react';

export interface ViewportLayout {
  width: number;
  height: number;
  /** True when the screen is taller than it is wide (tablet vertical / portrait phone) */
  isPortrait: boolean;
  /** True when width is constrained enough that a single full desktop toolbar would overflow */
  isCompactWidth: boolean;
  /** True on narrow phone screens (< 640px) */
  isPhone: boolean;
  /** True when the toolbar should collapse/split into two compact layers */
  useTwoLayerToolbar: boolean;
}

function readViewport(): ViewportLayout {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 800,
      isPortrait: false,
      isCompactWidth: false,
      isPhone: false,
      useTwoLayerToolbar: false,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const isPhone = width < 640;
  const isCompactWidth = width < 1100;
  const useTwoLayerToolbar = isPortrait || width < 1024;
  return { width, height, isPortrait, isCompactWidth, isPhone, useTwoLayerToolbar };
}

/**
 * Tracks viewport orientation & width dynamically so toolbars, headers,
 * and split-screen layouts adapt seamlessly when rotating a tablet between
 * vertical (portrait) and horizontal (landscape).
 */
export function useViewportLayout(): ViewportLayout {
  const [layout, setLayout] = useState<ViewportLayout>(() => readViewport());

  useEffect(() => {
    let rafId: number | null = null;
    const schedule = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const next = readViewport();
        setLayout((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.isPortrait === next.isPortrait &&
          prev.useTwoLayerToolbar === next.useTwoLayerToolbar
            ? prev
            : next
        );
      });
    };

    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });
    const mq = window.matchMedia?.('(orientation: portrait)');
    mq?.addEventListener?.('change', schedule);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      mq?.removeEventListener?.('change', schedule);
    };
  }, []);

  return layout;
}
