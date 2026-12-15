// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { sentence } from '@/lib/utils';
import type { AuditEntry, Paginated } from '@/types';
import Filters from '@/ui/filters';
import NativeSelect from '@/ui/native-select';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';

interface Entry extends AuditEntry {
    subject_type: string;
    subject_id: number;
}

interface Props {
    entries: Paginated<Entry>;
    subjects: string[];
    filters: { subject: string; action: string };
}

const pages: Record<string, (id: number) => string> = {
    allocation: (id) => `/allocations/${id}`,
    group: (id) => `/groups/${id}`,
    project: (id) => `/projects/${id}`,
    user: (id) => `/users/${id}/edit`,
};

function show(value: unknown): string {
    if (value === null || value === undefined || value === '') {
        return 'nothing';
    }

    return typeof value === 'object' ? JSON.stringify(value) : String(value as string | number | boolean);
}

export default function Index({ entries, subjects, filters }: Props) {
    return (
        <>
            <PageHeader title="Change log" context="Who changed what, newest first." />
            <Filters action="/change-log">
                <NativeSelect
                    name="subject"
                    aria-label="Kind of record"
                    placeholder="Any record"
                    options={subjects.map((subject) => ({ value: subject, label: sentence(subject) }))}
                    defaultValue={filters.subject}
                />
                <NativeSelect
                    name="action"
                    aria-label="Action"
                    placeholder="Any action"
                    options={['created', 'updated', 'deleted'].map((action) => ({
                        value: action,
                        label: sentence(action),
                    }))}
                    defaultValue={filters.action}
                />
            </Filters>
            {entries.data.length === 0 ? (
                <Nothing>No changes match.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>When</TableHead>
                            <TableHead>Who</TableHead>
                            <TableHead>Record</TableHead>
                            <TableHead>Change</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {entries.data.map((entry) => (
                            <TableRow key={entry.id} className="align-top">
                                <TableCell className="text-muted-foreground tabular-nums">
                                    <time dateTime={entry.created_at}>
                                        {new Date(entry.created_at).toLocaleString()}
                                    </time>
                                </TableCell>
                                <TableCell>{entry.user?.name ?? 'ColdFront'}</TableCell>
                                <TableCell>
                                    {pages[entry.subject_type] && entry.action !== 'deleted' ? (
                                        <Link
                                            href={pages[entry.subject_type](entry.subject_id)}
                                            className="text-primary hover:underline"
                                        >
                                            {sentence(entry.subject_type)} {entry.subject_id}
                                        </Link>
                                    ) : (
                                        `${sentence(entry.subject_type)} ${entry.subject_id}`
                                    )}
                                </TableCell>
                                <TableCell className="min-w-64 break-words whitespace-normal">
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
            <Pagination links={entries.links} />
        </>
    );
}
