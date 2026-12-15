// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Meter, Panel } from '@coldfront/ui';

interface Props {
    path: string;
    used: string;
    limit: string;
    percent: number;
}

export default function UsageCard({ path, used, limit, percent }: Props) {
    return (
        <Panel title="Storage usage">
            <p className="mb-2 tabular-nums">
                {used} of {limit} used
            </p>
            <Meter label="Storage used" percent={percent} />
            <p className="text-muted-foreground mt-3 font-mono text-xs break-words">{path}</p>
        </Panel>
    );
}
