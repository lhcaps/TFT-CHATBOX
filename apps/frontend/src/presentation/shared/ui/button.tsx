import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-[transform,background-color,border-color,color,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400/70 disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-amber-accent text-[oklch(0.16_0.015_70)] hover:bg-amber-hover font-semibold',
        primary: 'bg-amber-soft text-amber-accent border border-amber-border hover:bg-elevated font-semibold',
        secondary: 'bg-surface border border-border text-ink-secondary hover:bg-elevated hover:text-ink hover:border-border-strong',
        ghost: 'text-ink-muted hover:bg-elevated hover:text-ink',
        outline: 'border border-border bg-canvas text-ink-secondary hover:border-amber-border hover:text-ink',
        destructive: 'bg-danger-soft text-danger border border-danger/40 hover:brightness-110 font-semibold',
        emerald: 'bg-ok-soft text-ok border border-ok/45 hover:brightness-110 font-semibold',
        link: 'text-amber-accent underline-offset-4 hover:underline',
      },
      size: {
        xs: 'min-h-[24px] px-1.5 text-[11px] rounded',
        sm: 'min-h-[var(--ui-btn-h)] px-2 text-[var(--ui-xs)] rounded',
        md: 'min-h-[34px] px-3 text-[var(--ui-sm)] rounded-md',
        lg: 'h-10 px-5 text-sm rounded-lg',
        icon: 'h-[var(--ui-btn-h)] w-[var(--ui-btn-h)] p-0 rounded',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'sm',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? 'span' : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
