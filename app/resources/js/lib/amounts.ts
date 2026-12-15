// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { Usage } from '@/types';

const SIZES = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** Matches the sizes that the server formats, which are powers of 1024. */
export function formatAmount(amount: number, unit: Usage['unit']): string {
    if (unit === 'cpu_hours') {
        return amount.toLocaleString();
    }
    const exponent = amount > 0 ? Math.min(SIZES.length - 1, Math.floor(Math.log2(amount) / 10)) : 0;

    return `${(amount / 1024 ** exponent).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${SIZES[exponent]}`;
}
