// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '@coldfront/ui';
import type { ReactNode } from 'react';

export interface WorkData {
    id: number;
    title: string;
    details: string;
    url: string;
}

/** A publication or an award. Children go at its end. */
export default function Work({ work, children }: { work: WorkData; children?: ReactNode }) {
    return (
        <Item role="listitem" size="sm" className="items-start rounded-none border-0 border-b-border border-b px-0">
            <ItemContent className="min-w-0 basis-64">
                <ItemTitle className="text-pretty">
                    {work.url ? (
                        <a href={work.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            {work.title}
                        </a>
                    ) : (
                        work.title
                    )}
                </ItemTitle>
                <ItemDescription>{work.details}</ItemDescription>
            </ItemContent>
            {children && <ItemActions>{children}</ItemActions>}
        </Item>
    );
}
