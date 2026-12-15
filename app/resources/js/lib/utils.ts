// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge Tailwind class names, letting later classes win over earlier ones of the same kind.
 *
 * Exported from `@coldfront/ui` so a plugin can override a component's classes predictably --
 * plain string concatenation would leave both `p-2` and `p-4` in the output and let source order
 * in the stylesheet decide.
 */
export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}
