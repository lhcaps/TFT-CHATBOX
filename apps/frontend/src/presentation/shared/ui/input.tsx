import * as React from 'react';
import { cn } from '../utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        'w-full h-[var(--ui-btn-h)] rounded border border-border bg-canvas px-2 text-[var(--ui-xs)] text-ink placeholder:text-ink-muted focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 focus:border-amber-border transition-colors duration-100 disabled:opacity-45 disabled:pointer-events-none',
        type === 'number' &&
          'tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export { Input };
