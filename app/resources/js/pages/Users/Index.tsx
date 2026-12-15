// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import type { Paginated, User } from '@/types';
import Filters from '@/ui/filters';
import FormDialog from '@/ui/form-dialog';
import NativeSelect from '@/ui/native-select';
import Nothing from '@/ui/nothing';
import PageHeader from '@/ui/page-header';
import Pagination from '@/ui/pagination';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/ui/shadcn/table';
import StatusBadge from '@/ui/status-badge';
import UserFields from '@/ui/user-fields';

interface Props {
    users: Paginated<User>;
    filters: { q: string; status: string };
}

const statuses = [
    { value: 'active', label: 'Active' },
    { value: 'deactivated', label: 'Deactivated' },
    { value: 'administrators', label: 'Administrators' },
];

export default function Index({ users, filters }: Props) {
    return (
        <>
            <PageHeader title="Users">
                <FormDialog
                    trigger={<Button>New user</Button>}
                    title="New user"
                    description="They get an email with a link to choose a password."
                    submit="Add user"
                    action="/users"
                    method="post"
                >
                    <UserFields />
                </FormDialog>
            </PageHeader>
            <Filters action="/users">
                <Input
                    type="search"
                    name="q"
                    aria-label="Name, username or email"
                    placeholder="Name, username or email"
                    className="w-60"
                    defaultValue={filters.q}
                />
                <NativeSelect
                    name="status"
                    aria-label="Kind of user"
                    placeholder="Everyone"
                    options={statuses}
                    defaultValue={filters.status}
                />
            </Filters>
            {users.data.length === 0 ? (
                <Nothing>No one matches. Try part of a name, or choose “Everyone”.</Nothing>
            ) : (
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Username</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Role</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {users.data.map((user) => (
                            <TableRow key={user.id}>
                                <TableCell>
                                    <span className="flex items-center gap-2">
                                        <Link
                                            href={`/users/${user.id}/edit`}
                                            className="text-primary font-medium hover:underline"
                                        >
                                            {user.name}
                                        </Link>
                                        {user.deactivated_at && <StatusBadge status="deactivated" />}
                                    </span>
                                </TableCell>
                                <TableCell className="font-mono">{user.username}</TableCell>
                                <TableCell>{user.email}</TableCell>
                                <TableCell>{user.is_admin ? 'Administrator' : 'User'}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <Pagination links={users.links} />
        </>
    );
}
