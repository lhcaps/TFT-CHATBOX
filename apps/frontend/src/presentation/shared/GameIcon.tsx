import { useState, useEffect } from 'react';

interface GameIconProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tierRing?: string;
  rounded?: 'sm' | 'md' | 'full';
  className?: string;
  eager?: boolean;
}

const SIZE_MAP = {
  xs: 'w-5 h-5 text-[9px]',
  sm: 'w-7 h-7 text-[10px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-12 h-12 text-sm',
};

const ROUND_MAP = {
  sm: 'rounded',
  md: 'rounded-md',
  full: 'rounded-full',
};

function getMonogram(label: string): string {
  const cleaned = label.replace(/[^a-zA-Z0-9À-ỹ\s]/g, '').trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function GameIcon({
  src,
  alt,
  size = 'md',
  tierRing = 'border-border',
  rounded = 'md',
  className = '',
  eager,
}: GameIconProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'fallback'>(
    src ? 'loading' : 'fallback',
  );

  useEffect(() => {
    setStatus(src ? 'loading' : 'fallback');
  }, [src]);

  const isLocal = Boolean(src && src.startsWith('/icons/'));
  const shouldEager = eager !== undefined ? eager : isLocal;

  const baseCls = `shrink-0 overflow-hidden border bg-elevated flex items-center justify-center select-none ${SIZE_MAP[size]} ${ROUND_MAP[rounded]} ${tierRing} ${className}`;

  if (!src || status === 'fallback') {
    return (
      <span
        data-game-icon-status="fallback"
        aria-label={alt}
        className={`${baseCls} font-mono font-bold text-ink tracking-tight`}
      >
        {getMonogram(alt)}
      </span>
    );
  }

  return (
    <span data-game-icon-status={status} className={baseCls}>
      <img
        src={src}
        alt={alt}
        loading={shouldEager ? undefined : 'lazy'}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('fallback')}
        className="w-full h-full object-cover"
      />
    </span>
  );
}
