import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex h-8 w-full min-w-0 rounded-md border border-border bg-canvas/85 px-2.5 py-1 font-mono text-[11.5px] text-ink placeholder:text-ink-muted transition-colors duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline-none focus-visible:border-amber-accent focus-visible:ring-1 focus-visible:ring-amber-accent/60 disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
Input.displayName = 'Input';
