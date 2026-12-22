import { useCallback, useRef, useState } from 'react';
import type { PageData } from '../types/folio';

interface StackEntry {
  past: PageData[];
  future: PageData[];
}

const MAX_HISTORY = 35;

export function usePageHistory() {
  const stacksRef = useRef<Map<string, StackEntry>>(new Map());
  const [, setTick] = useState(0);

  const getStack = (pageId: string): StackEntry => {
    let entry = stacksRef.current.get(pageId);
    if (!entry) {
      entry = { past: [], future: [] };
      stacksRef.current.set(pageId, entry);
    }
    return entry;
  };

  const pushSnapshot = useCallback((snapshot: PageData) => {
    const entry = getStack(snapshot.id);
    const cloned: PageData = {
      ...snapshot,
      strokes: snapshot.strokes.slice(),
      texts: snapshot.texts.slice(),
      tapes: snapshot.tapes.slice(),
      images: snapshot.images.slice(),
    };
    entry.past.push(cloned);
    if (entry.past.length > MAX_HISTORY) entry.past.shift();
    entry.future = [];
    setTick((t) => t + 1);
  }, []);

  const undo = useCallback((current: PageData): PageData | null => {
    const entry = getStack(current.id);
    if (entry.past.length === 0) return null;
    const prev = entry.past.pop()!;
    entry.future.push({
      ...current,
      strokes: current.strokes.slice(),
      texts: current.texts.slice(),
      tapes: current.tapes.slice(),
      images: current.images.slice(),
    });
    setTick((t) => t + 1);
    return prev;
  }, []);

  const redo = useCallback((current: PageData): PageData | null => {
    const entry = getStack(current.id);
    if (entry.future.length === 0) return null;
    const next = entry.future.pop()!;
    entry.past.push({
      ...current,
      strokes: current.strokes.slice(),
      texts: current.texts.slice(),
      tapes: current.tapes.slice(),
      images: current.images.slice(),
    });
    setTick((t) => t + 1);
    return next;
  }, []);

  const canUndo = useCallback((pageId: string) => {
    return (stacksRef.current.get(pageId)?.past.length || 0) > 0;
  }, []);

  const canRedo = useCallback((pageId: string) => {
    return (stacksRef.current.get(pageId)?.future.length || 0) > 0;
  }, []);

  return { pushSnapshot, undo, redo, canUndo, canRedo };
}
