import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[11px] leading-tight tabular-nums transition-colors duration-100',
  {
    variants: {
      variant: {
        neutral: 'border-border bg-canvas text-ink-secondary',
        gold: 'border-amber-border bg-amber-soft text-amber-accent font-semibold',
        emerald: 'border-ok/40 bg-ok-soft text-ok font-semibold',
        crimson: 'border-danger/45 bg-danger-soft text-danger font-semibold',
        cyan: 'border-[oklch(0.68_0.11_220/0.45)] bg-[oklch(0.68_0.11_220/0.12)] text-[oklch(0.82_0.08_220)] font-semibold',
        prismatic: 'border-[oklch(0.72_0.10_310/0.55)] bg-[oklch(0.72_0.10_310/0.14)] text-[oklch(0.86_0.08_310)] font-semibold',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
