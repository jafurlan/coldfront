// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router } from '@inertiajs/react';
import {
    Button,
    ConfirmButton,
    FormDialog,
    Nothing,
    PageHeader,
    Panel,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@coldfront/ui';
import { ClusterFields, LevelFields, PartitionFields, type Level, type Partition } from './forms';

interface Cluster {
    id: number;
    name: string;
    partitions: Partition[];
}

interface Props {
    clusters: Cluster[];
    levels: Level[];
    canManage: boolean;
}

export default function Clusters({ clusters, levels, canManage }: Props) {
    return (
        <>
            <PageHeader title="Clusters" context="Slurm clusters and their partitions.">
                {canManage && (
                    <FormDialog
                        trigger={<Button>New cluster</Button>}
                        title="New cluster"
                        submit="Add cluster"
                        action="/slurm/clusters"
                        method="post"
                    >
                        <ClusterFields />
                    </FormDialog>
                )}
            </PageHeader>
            {clusters.length === 0 && <Nothing>No cluster has been added to ColdFront.</Nothing>}
            {clusters.map((cluster) => (
                <Panel
                    key={cluster.id}
                    title={cluster.name}
                    action={
                        <div className="flex flex-wrap items-center gap-2">
                            {canManage && <ManageCluster cluster={cluster} />}
                            <Button size="sm" variant="outline" asChild>
                                <Link href={`/allocations/create?type=slurm.cluster&resource=${cluster.id}`}>
                                    Request whole cluster
                                </Link>
                            </Button>
                        </div>
                    }
                >
                    {cluster.partitions.length === 0 ? (
                        <Nothing>This cluster has no partitions.</Nothing>
                    ) : (
                        <Partitions cluster={cluster} canManage={canManage} />
                    )}
                </Panel>
            ))}
            {canManage && <Levels levels={levels} />}
        </>
    );
}

function ManageCluster({ cluster }: { cluster: Cluster }) {
    return (
        <>
            <FormDialog
                trigger={
                    <Button size="sm" variant="ghost" aria-label={`Rename ${cluster.name}`}>
                        Rename
                    </Button>
                }
                title={`Rename ${cluster.name}`}
                submit="Save cluster"
                action={`/slurm/clusters/${cluster.id}`}
                method="put"
            >
                <ClusterFields cluster={cluster} />
            </FormDialog>
            <ConfirmButton
                size="sm"
                variant="ghost"
                label="Delete"
                question={`Delete ${cluster.name}?`}
                consequence="No one can request it any more. This only works when it has no partitions and has never had an allocation."
                onConfirm={() => router.delete(`/slurm/clusters/${cluster.id}`, { preserveScroll: true })}
            />
            <FormDialog
                trigger={
                    <Button size="sm" variant="outline" aria-label={`New partition on ${cluster.name}`}>
                        New partition
                    </Button>
                }
                title={`New partition on ${cluster.name}`}
                submit="Add partition"
                action={`/slurm/clusters/${cluster.id}/partitions`}
                method="post"
            >
                <PartitionFields />
            </FormDialog>
        </>
    );
}

function Partitions({ cluster, canManage }: { cluster: Cluster; canManage: boolean }) {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Partition</TableHead>
                    <TableHead className="text-right">Nodes</TableHead>
                    <TableHead className="text-right">Longest job</TableHead>
                    <TableHead className="text-right">State</TableHead>
                    {canManage && (
                        <TableHead className="w-36">
                            <span className="sr-only">Actions</span>
                        </TableHead>
                    )}
                </TableRow>
            </TableHeader>
            <TableBody>
                {cluster.partitions.map((partition) => (
                    <TableRow key={partition.id}>
                        <TableCell className="font-mono">{partition.name}</TableCell>
                        <TableCell className="text-right tabular-nums">{partition.nodes}</TableCell>
                        <TableCell className="text-right tabular-nums">{partition.max_hours} hours</TableCell>
                        <TableCell className="text-right">
                            {partition.up ? 'Up' : <span className="text-destructive font-medium">Down</span>}
                        </TableCell>
                        {canManage && (
                            <TableCell className="text-right">
                                <FormDialog
                                    trigger={
                                        <Button size="sm" variant="ghost" aria-label={`Edit ${partition.name}`}>
                                            Edit
                                        </Button>
                                    }
                                    title={`Edit ${partition.name}`}
                                    submit="Save partition"
                                    action={`/slurm/partitions/${partition.id}`}
                                    method="put"
                                >
                                    <PartitionFields partition={partition} />
                                </FormDialog>
                                <ConfirmButton
                                    size="sm"
                                    variant="ghost"
                                    label="Delete"
                                    question={`Delete ${partition.name}?`}
                                    consequence="This only works when it has never had an allocation. To stop new requests, edit it and mark it as down."
                                    onConfirm={() =>
                                        router.delete(`/slurm/partitions/${partition.id}`, { preserveScroll: true })
                                    }
                                />
                            </TableCell>
                        )}
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    );
}

function Levels({ levels }: { levels: Level[] }) {
    return (
        <Panel
            title="Priorities"
            action={
                <FormDialog
                    trigger={
                        <Button size="sm" variant="outline">
                            New priority
                        </Button>
                    }
                    title="New priority"
                    submit="Add priority"
                    action="/slurm/qos"
                    method="post"
                >
                    <LevelFields />
                </FormDialog>
            }
        >
            <p className="text-muted-foreground mb-3 max-w-prose">
                People choose one when they request time on a cluster.
            </p>
            {levels.length === 0 ? (
                <Nothing>There are no priorities, so every job uses the cluster's default.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Label</TableHead>
                            <TableHead>QOS</TableHead>
                            <TableHead className="w-36">
                                <span className="sr-only">Actions</span>
                            </TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {levels.map((level) => (
                            <TableRow key={level.id}>
                                <TableCell className="whitespace-normal">{level.description}</TableCell>
                                <TableCell className="font-mono">{level.name}</TableCell>
                                <TableCell className="text-right">
                                    <FormDialog
                                        trigger={
                                            <Button size="sm" variant="ghost" aria-label={`Edit ${level.name}`}>
                                                Edit
                                            </Button>
                                        }
                                        title={`Edit ${level.name}`}
                                        submit="Save priority"
                                        action={`/slurm/qos/${level.id}`}
                                        method="put"
                                    >
                                        <LevelFields level={level} />
                                    </FormDialog>
                                    <ConfirmButton
                                        size="sm"
                                        variant="ghost"
                                        label="Delete"
                                        question={`Delete ${level.name}?`}
                                        consequence="Requests stop offering it. This only works when no open allocation uses it."
                                        onConfirm={() =>
                                            router.delete(`/slurm/qos/${level.id}`, { preserveScroll: true })
                                        }
                                    />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Panel>
    );
}
