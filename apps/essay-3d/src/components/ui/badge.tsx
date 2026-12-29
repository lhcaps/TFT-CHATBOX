import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider tabular-nums leading-none',
  {
    variants: {
      variant: {
        default: 'border-border bg-elevated text-ink-secondary',
        amber: 'border-amber-border bg-amber-soft text-amber-accent',
        ok: 'border-ok/35 bg-ok-soft text-ok',
        danger: 'border-danger/40 bg-danger-soft text-[oklch(0.8_0.13_24)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
