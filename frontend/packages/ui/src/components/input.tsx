// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';

import { cn } from '../lib/cn.js';

/**
 * The shared shape of every text-like control.
 *
 * Exported so a plugin rendering its own control can look like the host's without copying a class
 * list that will drift. `aria-invalid` carries the error state rather than a prop, because the
 * attribute has to be there for assistive technology either way.
 */
export const controlClassName = cn(
  'w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm',
  'placeholder:text-muted-foreground',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  'disabled:cursor-not-allowed disabled:opacity-60',
  'aria-[invalid=true]:border-destructive aria-[invalid=true]:ring-destructive/30',
);

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(controlClassName, 'h-9', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(controlClassName, 'min-h-24', className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<'select'>) {
  return <select className={cn(controlClassName, 'h-9', className)} {...props} />;
}

export function Checkbox({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      type="checkbox"
      className={cn(
        'size-4 rounded border-border text-primary',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}
