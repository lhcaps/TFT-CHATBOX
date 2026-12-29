import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-mono text-[11px] font-semibold tracking-wide transition-[background-color,border-color,color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-accent focus-visible:ring-offset-1 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-55 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default: 'bg-amber-accent text-[oklch(0.16_0.015_70)] border border-amber-accent hover:bg-amber-hover hover:border-amber-hover',
        secondary: 'bg-surface/95 text-ink border border-border hover:bg-elevated hover:border-amber-border',
        ghost: 'bg-transparent text-ink-secondary border border-transparent hover:bg-elevated hover:text-ink',
        destructive: 'bg-danger-soft text-[oklch(0.8_0.13_24)] border border-danger/50 hover:bg-danger/25',
        active: 'bg-amber-soft text-amber-accent border border-amber-border',
      },
      size: {
        default: 'h-8 px-3',
        sm: 'h-7 px-2.5 text-[10.5px]',
        lg: 'h-9 px-3.5 text-[11.5px]',
        icon: 'h-7 w-7',
      },
    },
    defaultVariants: {
      variant: 'secondary',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { buttonVariants };
