// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { createContext, type ReactNode } from 'react';

/** True inside the side column, where each Panel is a card. */
export const InRail = createContext(false);

/** The main content of a page, and what belongs next to it. */
export default function Columns({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
    if (!aside) {
        return children;
    }

    return (
        <div className="grid items-start gap-x-10 gap-y-8 *:min-w-0 lg:grid-cols-[1fr_19rem] print:block">
            <div>{children}</div>
            <aside className="grid gap-4 *:min-w-0 print:hidden">
                <InRail value>{aside}</InRail>
            </aside>
        </div>
    );
}
