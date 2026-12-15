// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names. When two set the same thing, such as p-2 and p-4, the later one wins. */
export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

/** Turns a stored name such as "storage.quota" into "Storage quota". */
export function sentence(name: string) {
    const words = name.replace(/[._]/g, ' ');

    return words.charAt(0).toUpperCase() + words.slice(1);
}
