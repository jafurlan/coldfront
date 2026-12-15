// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Meter, Panel } from '@coldfront/ui';
import type { System } from './Systems';

export default function SpaceCard({ systems }: { systems: System[] }) {
    return (
        <Panel title="Space promised">
            <ul className="grid gap-4">
                {systems.map((system) => (
                    <li key={system.id}>
                        <p className="mb-1.5 flex flex-wrap justify-between gap-x-3">
                            <span className="font-medium">{system.name}</span>
                            <span className="text-muted-foreground tabular-nums">
                                {system.promised} of {system.capacity}
                            </span>
                        </p>
                        <Meter label={`Space promised on ${system.name}`} percent={system.percent} />
                    </li>
                ))}
            </ul>
        </Panel>
    );
}
