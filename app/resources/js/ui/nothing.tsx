// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ReactNode } from 'react';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from '@/ui/shadcn/empty';

/** Takes the place of an empty list. Say what would be here, and pass a button that starts it. */
export default function Nothing({ children, action }: { children: ReactNode; action?: ReactNode }) {
    return (
        <Empty className="gap-4 border md:p-8">
            <EmptyHeader>
                <EmptyDescription>{children}</EmptyDescription>
            </EmptyHeader>
            {action && <EmptyContent>{action}</EmptyContent>}
        </Empty>
    );
}
