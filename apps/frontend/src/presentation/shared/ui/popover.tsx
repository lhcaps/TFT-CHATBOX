import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useDismissableLayer } from '../hooks/useDismissableLayer';
import { cn } from '../utils';

export interface PopoverProps {
  open: boolean;
  onClose: () => void;
  anchorRect?: DOMRect | null;
  triggerRef?: RefObject<HTMLElement | null>;
  width?: number;
  maxHeight?: number;
  align?: 'left' | 'center' | 'right';
  zIndex?: number;
  className?: string;
  role?: string;
  'data-testid'?: string;
  children: ReactNode;
  [dataAttr: `data-${string}`]: string | undefined;
}

/**
 * Portal-rendered Popover with viewport clamping, auto-flip near bottom/right edges,
 * solid Obsidian elevation (zero backdrop-blur), and universal click-outside + Esc dismiss.
 */
export function Popover({
  open,
  onClose,
  anchorRect,
  triggerRef,
  width = 320,
  maxHeight = 420,
  align = 'center',
  zIndex = 80,
  className,
  role = 'dialog',
  children,
  ...rest
}: PopoverProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; actualWidth: number }>({
    left: 16,
    top: 80,
    actualWidth: width,
  });

  useDismissableLayer({ open, onClose, contentRef, triggerRef });

  useLayoutEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const actualWidth = Math.min(width, vw - 16);
    const rect = anchorRect ?? triggerRef?.current?.getBoundingClientRect() ?? null;
    const measuredH = contentRef.current?.offsetHeight || Math.min(maxHeight, 320);

    if (!rect) {
      setCoords({
        left: Math.max(8, Math.round((vw - actualWidth) / 2)),
        top: Math.max(8, Math.round(Math.min(120, (vh - measuredH) / 2))),
        actualWidth,
      });
      return;
    }

    let left: number;
    if (align === 'left') left = rect.left;
    else if (align === 'right') left = rect.right - actualWidth;
    else left = rect.left + rect.width / 2 - actualWidth / 2;

    left = Math.max(8, Math.min(left, vw - actualWidth - 8));

    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    let top: number;
    if (spaceBelow >= Math.min(measuredH, 220) || spaceBelow >= spaceAbove) {
      top = Math.max(8, Math.min(rect.bottom + 6, vh - Math.min(measuredH, vh - 16) - 8));
    } else {
      top = Math.max(8, rect.top - measuredH - 6);
    }

    setCoords({ left: Math.round(left), top: Math.round(top), actualWidth });
  }, [open, anchorRect, triggerRef, width, maxHeight, align]);

  // Reposition gently if viewport resizes while open
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const vw = window.innerWidth;
      setCoords((prev) => ({
        ...prev,
        actualWidth: Math.min(width, vw - 16),
        left: Math.max(8, Math.min(prev.left, vw - Math.min(width, vw - 16) - 8)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, width]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={contentRef}
      role={role}
      style={{
        position: 'fixed',
        left: coords.left,
        top: coords.top,
        width: coords.actualWidth,
        maxHeight: `min(${maxHeight}px, 84dvh)`,
        zIndex,
      }}
      className={cn(
        'rounded-lg border border-border-strong bg-elevated text-ink shadow-2xl overflow-y-auto dark-scroll',
        className,
      )}
      {...rest}
    >
      {children}
    </div>,
    document.body,
  );
}
