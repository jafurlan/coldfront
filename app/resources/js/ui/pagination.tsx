// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { PageLink } from '@/types';
import { Button } from '@/ui/shadcn/button';
import { PaginationContent, PaginationItem, Pagination as PaginationRoot } from '@/ui/shadcn/pagination';

export default function Pagination({ links }: { links: PageLink[] }) {
    if (links.length <= 3) {
        return null;
    }
    // The framework writes the first and last labels as HTML, with an arrow.
    const label = (index: number) =>
        index === 0 ? 'Previous' : index === links.length - 1 ? 'Next' : links[index].label;

    return (
        <PaginationRoot aria-label="Pages" className="justify-start">
            <PaginationContent className="flex-wrap">
                {links.map((link, index) => (
                    <PaginationItem key={index}>
                        <Button
                            size="sm"
                            variant={link.active ? 'secondary' : 'ghost'}
                            asChild={link.url !== null}
                            disabled={link.url === null}
                        >
                            {link.url ? (
                                <Link href={link.url} aria-current={link.active ? 'page' : undefined}>
                                    {label(index)}
                                </Link>
                            ) : (
                                label(index)
                            )}
                        </Button>
                    </PaginationItem>
                ))}
            </PaginationContent>
        </PaginationRoot>
    );
}
