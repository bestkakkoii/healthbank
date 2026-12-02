// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils.ts';

// shadcn/ui Button owned in-repo (not an npm component): Radix Slot for `asChild`
// composition and cva for variants. Used for lightweight shell/presentation
// controls; antd owns data-dense widgets (forms, pickers, tables, pagination).
const buttonVariants = cva(
  'inline-flex max-w-full items-center justify-center gap-2 rounded-[var(--radius)] text-center text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-[var(--color-primary)] text-[var(--color-primary-foreground)] hover:opacity-90',
        secondary: 'border border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-foreground)] hover:bg-[var(--color-background)]',
        ghost: 'text-[var(--color-foreground)] hover:bg-[var(--color-muted)]',
        // danger: quiet destructive action (e.g. remove a band); the palette's
        // --danger follows the light/dark theme.
        danger: 'text-[var(--danger)] hover:bg-[var(--color-muted)]',
      },
      // icon: square touch target that scales with the root font size (45px at the
      // default 112.5%), matching the app's .icon-button minimum of 44px.
      size: { md: 'min-h-10 px-4 py-2', sm: 'min-h-8 px-3 py-1', lg: 'min-h-12 px-6 py-2 text-base', icon: 'size-10 p-0' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, type, ...props }: ButtonProps) {
  const Component = asChild ? Slot : 'button';
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...(asChild ? {} : { type: type ?? 'button' })} {...props} />;
}

export { buttonVariants };
