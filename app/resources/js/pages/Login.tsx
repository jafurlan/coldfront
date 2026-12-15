// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Head, usePage } from '@inertiajs/react';
import { Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import CheckField from '@/ui/check-field';
import Field from '@/ui/field';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';

export default function Login() {
    const { name } = usePage<SharedProps>().props;

    return (
        <main className="mx-auto grid min-h-screen max-w-sm content-center gap-6 px-4">
            <Head title="Log in" />
            <h1 className="flex items-center gap-2 text-xl font-semibold">
                <Snowflake className="text-brand size-6" aria-hidden />
                Log in to {name}
            </h1>
            <Form action="/login" method="post" resetOnError={['password']} className="grid gap-4">
                {({ processing }) => (
                    <>
                        <Field name="email" label="Email" required>
                            {(control) => <Input {...control} type="email" autoComplete="username" autoFocus />}
                        </Field>
                        <Field name="password" label="Password" required>
                            {(control) => <Input {...control} type="password" autoComplete="current-password" />}
                        </Field>
                        <CheckField name="remember" label="Keep me logged in" />
                        <Button type="submit" disabled={processing}>
                            Log in
                        </Button>
                    </>
                )}
            </Form>
        </main>
    );
}

Login.layout = (page: ReactNode) => page;
