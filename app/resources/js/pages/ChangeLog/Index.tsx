// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, router } from '@inertiajs/react';
import type { AuditEntry, Paginated } from '@/types';
import NativeSelect from '@/ui/native-select';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import Panel from '@/ui/panel';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

interface Entry extends AuditEntry {
    subject_type: string;
    subject_id: number;
}

interface Props {
    entries: Paginated<Entry>;
    subjects: string[] | null;
    filters: { subject: string; action: string };
}

const pages: Record<string, string> = { allocation: '/allocations', project: '/projects' };

function sentence(name: string): string {
    const words = name.replace(/[._]/g, ' ');

    return words[0].toUpperCase() + words.slice(1);
}

function show(value: unknown): string {
    if (value === null || value === undefined || value === '') {
        return 'nothing';
    }

    return typeof value === 'object' ? JSON.stringify(value) : String(value as string | number | boolean);
}

export default function Index({ entries, subjects, filters }: Props) {
    const filter = (change: Partial<Props['filters']>) =>
        router.get(
            '/change-log',
            Object.fromEntries(Object.entries({ ...filters, ...change }).filter(([, value]) => value !== '')),
        );

    return (
        <>
            <PageHeader title="Change log" context="Who changed what, newest first.">
                <NativeSelect
                    aria-label="Kind of record"
                    className="w-48"
                    placeholder="Any record"
                    options={(subjects ?? []).map((subject) => ({ value: subject, label: sentence(subject) }))}
                    value={filters.subject}
                    onChange={(event) => filter({ subject: event.target.value })}
                />
                <NativeSelect
                    aria-label="Action"
                    className="w-36"
                    placeholder="Any action"
                    options={['created', 'updated', 'deleted'].map((action) => ({
                        value: action,
                        label: sentence(action),
                    }))}
                    value={filters.action}
                    onChange={(event) => filter({ action: event.target.value })}
                />
            </PageHeader>
            <Panel flush>
                {entries.data.length === 0 ? (
                    <p className="text-muted-foreground px-4 py-6 text-center">Nothing has changed yet.</p>
                ) : (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="px-4">When</TableHead>
                                <TableHead>Who</TableHead>
                                <TableHead>Record</TableHead>
                                <TableHead>Change</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {entries.data.map((entry) => (
                                <TableRow key={entry.id} className="align-top">
                                    <TableCell className="text-muted-foreground px-4 tabular-nums">
                                        <time dateTime={entry.created_at}>
                                            {new Date(entry.created_at).toLocaleString()}
                                        </time>
                                    </TableCell>
                                    <TableCell>{entry.user?.name ?? 'ColdFront'}</TableCell>
                                    <TableCell>
                                        {pages[entry.subject_type] && entry.action !== 'deleted' ? (
                                            <Link
                                                href={`${pages[entry.subject_type]}/${entry.subject_id}`}
                                                className="text-primary hover:underline"
                                            >
                                                {sentence(entry.subject_type)} {entry.subject_id}
                                            </Link>
                                        ) : (
                                            `${sentence(entry.subject_type)} ${entry.subject_id}`
                                        )}
                                    </TableCell>
                                    <TableCell className="min-w-64 pr-4 break-words whitespace-normal">
                                        {Object.keys(entry.changes).length === 0
                                            ? sentence(entry.action)
                                            : Object.entries(entry.changes).map(([column, [before, after]]) => (
                                                  <p key={column}>
                                                      {sentence(column)} from{' '}
                                                      <span className="text-muted-foreground">{show(before)}</span> to{' '}
                                                      <span className="font-medium">{show(after)}</span>
                                                  </p>
                                              ))}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Panel>
            <Pagination links={entries.links} />
        </>
    );
}
