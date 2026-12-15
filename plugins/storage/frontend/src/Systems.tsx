// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import {
    Meter,
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';

export interface System {
    id: number;
    name: string;
    root_path: string;
    promised: string;
    capacity: string;
    percent: number;
}

export default function Systems({ systems }: { systems: System[] }) {
    return (
        <>
            <PageHeader title="Storage systems" context="Space promised to approved and active allocations." />
            <Panel flush>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="px-4">Name</TableHead>
                            <TableHead>Path</TableHead>
                            <TableHead>Promised</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {systems.map((system) => (
                            <TableRow key={system.id}>
                                <TableCell className="px-4 font-medium">{system.name}</TableCell>
                                <TableCell className="font-mono">{system.root_path}</TableCell>
                                <TableCell className="pr-4">
                                    <p className="mb-1 tabular-nums">
                                        {system.promised} of {system.capacity}
                                    </p>
                                    <Meter label={`Space promised on ${system.name}`} percent={system.percent} />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Panel>
        </>
    );
}
