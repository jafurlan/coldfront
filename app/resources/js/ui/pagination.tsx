// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { cn } from '@/lib/utils';
import type { PageLink } from '@/types';

export default function Pagination({ links }: { links: PageLink[] }) {
    if (links.length <= 3) {
        return null;
    }

    return (
        <nav aria-label="Pages" className="flex flex-wrap gap-1">
            {links.map((link, index) =>
                link.url ? (
                    <Link
                        key={index}
                        href={link.url}
                        aria-current={link.active ? 'page' : undefined}
                        className={cn('hover:bg-accent rounded-md px-2.5 py-1', link.active && 'bg-accent font-medium')}
                    >
                        {link.label}
                    </Link>
                ) : (
                    <span key={index} className="text-muted-foreground px-2.5 py-1">
                        {link.label}
                    </span>
                ),
            )}
        </nav>
    );
}
