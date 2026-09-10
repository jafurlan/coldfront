// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps, ReactNode } from 'react';

import { cn } from '../lib/cn.js';

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return (
    <label
      className={cn('text-sm font-medium text-foreground', 'peer-disabled:opacity-60', className)}
      {...props}
    />
  );
}

export interface FormFieldProps {
  id: string;
  label: ReactNode;
  /** Marked on the label rather than left to the control, where nothing announces it. */
  required?: boolean;
  description?: ReactNode;
  errors?: string[];
  children: ReactNode;
  className?: string;
}

/**
 * One labelled control, with its description and whatever the server said was wrong with it.
 *
 * The wiring is the point: the label is bound to the control by id, the description and the
 * errors are named in `aria-describedby` by the caller using the same ids this generates, and the
 * error is rendered as text rather than as colour alone.
 */
export function FormField({
  id,
  label,
  required = false,
  description,
  errors = [],
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span className="ml-1 text-destructive" aria-hidden>
            *
          </span>
        )}
        {required && <span className="sr-only"> (required)</span>}
      </Label>

      {children}

      {description !== undefined && description !== '' && (
        <p id={`${id}-description`} className="text-xs text-muted-foreground">
          {description}
        </p>
      )}

      {errors.length > 0 && (
        <ul id={`${id}-errors`} className="flex flex-col gap-0.5 text-xs text-destructive">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
