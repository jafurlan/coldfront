// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Panel } from '@coldfront/ui';
import { Link } from '@inertiajs/react';

interface Props {
    soFar: string;
    last: { month: string; total: string; url: string } | null;
}

export default function ChargesCard({ soFar, last }: Props) {
    return (
        <Panel title="Charges">
            <dl className="grid gap-1.5">
                <div className="flex justify-between gap-3">
                    <dt>This month so far</dt>
                    <dd className="font-semibold tabular-nums">{soFar}</dd>
                </div>
                {last && (
                    <div className="flex justify-between gap-3">
                        <dt>
                            <Link href={last.url} className="text-primary hover:underline">
                                {last.month}
                            </Link>
                        </dt>
                        <dd className="tabular-nums">{last.total}</dd>
                    </div>
                )}
            </dl>
        </Panel>
    );
}
