// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import Field from '@/ui/field';
import { Input } from '@/ui/shadcn/input';

export default function PasswordFields() {
    return (
        <>
            <Field name="password" label="Choose a password" help="At least 8 characters." required>
                {(control) => <Input {...control} type="password" autoComplete="new-password" />}
            </Field>
            <Field name="password_confirmation" label="Repeat the password" required>
                {(control) => <Input {...control} type="password" autoComplete="new-password" />}
            </Field>
        </>
    );
}
