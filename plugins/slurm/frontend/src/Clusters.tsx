// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import {
    Button,
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';

interface Cluster {
    id: number;
    name: string;
    partitions: { id: number; name: string; nodes: number; max_hours: number; up: boolean }[] | null;
}

export default function Clusters({ clusters }: { clusters: Cluster[] | null }) {
    return (
        <>
            <PageHeader title="Clusters" context="Slurm clusters and their partitions." />
            {(clusters ?? []).length === 0 && (
                <p className="text-muted-foreground">No cluster has been added to ColdFront.</p>
            )}
            {(clusters ?? []).map((cluster) => (
                <Panel
                    key={cluster.id}
                    title={cluster.name}
                    flush
                    action={
                        <Button size="sm" variant="outline" asChild>
                            <Link href={`/allocations/create?type=slurm.cluster&resource=${cluster.id}`}>
                                Request whole cluster
                            </Link>
                        </Button>
                    }
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">Partition</TableHead>
                                <TableHead className="text-right">Nodes</TableHead>
                                <TableHead className="text-right">Longest job</TableHead>
                                <TableHead className="pr-4 text-right">State</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {(cluster.partitions ?? []).map((partition) => (
                                <TableRow key={partition.id}>
                                    <TableCell className="px-4 font-mono">{partition.name}</TableCell>
                                    <TableCell className="text-right tabular-nums">{partition.nodes}</TableCell>
                                    <TableCell className="text-right tabular-nums">{partition.max_hours} hours</TableCell>
                                    <TableCell className="pr-4 text-right">
                                        {partition.up ? (
                                            'Up'
                                        ) : (
                                            <span className="text-destructive font-medium">Down</span>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Panel>
            ))}
        </>
    );
}
