// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { User } from '@/types';
import CheckField from '@/ui/check-field';
import Field from '@/ui/field';
import { Input } from '@/ui/shadcn/input';

export default function UserFields({ user }: { user?: User }) {
    return (
        <>
            <Field name="name" label="Name" required>
                {(control) => <Input {...control} autoComplete="off" defaultValue={user?.name} />}
            </Field>
            <Field name="username" label="Username" help="Their login name on clusters and storage systems." required>
                {(control) => (
                    <Input
                        {...control}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="font-mono"
                        defaultValue={user?.username}
                    />
                )}
            </Field>
            <Field name="email" label="Email" required>
                {(control) => <Input {...control} type="email" autoComplete="off" defaultValue={user?.email} />}
            </Field>
            <CheckField name="is_admin" label="Administrator" defaultChecked={user?.is_admin} />
        </>
    );
}
