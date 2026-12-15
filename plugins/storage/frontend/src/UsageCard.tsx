// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, Meter, Panel } from '@coldfront/ui';
import { useState } from 'react';

interface Props {
    path: string;
    used: string;
    limit: string;
    percent: number;
}

export default function UsageCard({ path, used, limit, percent }: Props) {
    const [showPath, setShowPath] = useState(false);

    return (
        <Panel title="Storage usage">
            <p className="mb-2 tabular-nums">
                {used} of {limit} used
            </p>
            <Meter label="Storage used" percent={percent} />
            <div className="mt-3">
                {showPath ? (
                    <p className="font-mono text-xs">{path}</p>
                ) : (
                    <Button size="sm" variant="outline" onClick={() => setShowPath(true)}>
                        Show path
                    </Button>
                )}
            </div>
        </Panel>
    );
}
