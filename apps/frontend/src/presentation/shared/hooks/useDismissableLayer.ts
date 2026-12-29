import { useEffect, useRef, type RefObject } from 'react';

interface DismissableEntry {
  id: number;
  onClose: () => void;
}

const layerStack: DismissableEntry[] = [];
let nextLayerId = 1;

export function hasOpenDismissableLayer(): boolean {
  return layerStack.length > 0;
}

export interface UseDismissableLayerOptions {
  open: boolean;
  onClose: () => void;
  contentRef: RefObject<HTMLElement | null>;
  triggerRef?: RefObject<HTMLElement | null>;
}

/**
 * Shared LIFO dismissable layer hook for all Portals, Popovers, Comboboxes & Drawers.
 * - Pointerdown outside both content & trigger closes immediately (non-blocking for DnD).
 * - Escape closes ONLY the top-most active layer.
 * - Guaranteed teardown on unmount or close.
 */
export function useDismissableLayer({
  open,
  onClose,
  contentRef,
  triggerRef,
}: UseDismissableLayerOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const entry: DismissableEntry = {
      id: nextLayerId++,
      onClose: () => onCloseRef.current(),
    };
    layerStack.push(entry);

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (contentRef.current?.contains(target)) return;
      if (triggerRef?.current?.contains(target)) return;
      // Only close if we're the top layer, OR if target isn't inside another registered layer
      const isTop = layerStack[layerStack.length - 1]?.id === entry.id;
      if (isTop) {
        onCloseRef.current();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const isTop = layerStack[layerStack.length - 1]?.id === entry.id;
      if (!isTop) return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      const idx = layerStack.findIndex((x) => x.id === entry.id);
      if (idx >= 0) layerStack.splice(idx, 1);
    };
  }, [open, contentRef, triggerRef]);
}
