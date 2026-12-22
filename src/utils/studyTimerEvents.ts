/**
 * Zero-overhead throttled writing-activity signal so PageCanvas, sticky notes,
 * and text inputs can wake the background auto-study timer without triggering
 * React re-renders on the drawing canvas.
 */
export const WRITING_ACTIVITY_EVENT = 'bookit:writing-activity';

let lastEmitTs = 0;

export function emitWritingActivity(force = false): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (!force && now - lastEmitTs < 950) return;
  lastEmitTs = now;
  window.dispatchEvent(new CustomEvent(WRITING_ACTIVITY_EVENT, { detail: { ts: now } }));
}
