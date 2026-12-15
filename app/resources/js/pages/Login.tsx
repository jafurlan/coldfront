// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import CheckField from '@/ui/check-field';
import Field from '@/ui/field';
import GuestLayout from '@/ui/guest-layout';
import { Button } from '@/ui/shadcn/button';
import { FieldGroup } from '@/ui/shadcn/field';
import { Input } from '@/ui/shadcn/input';

export default function Login() {
    const { name } = usePage<SharedProps>().props;

    return (
        <GuestLayout title="Log in">
            <div className="grid gap-1.5">
                <h1 className="text-3xl leading-tight font-semibold font-stretch-85%">Log in to {name}</h1>
                <p className="text-muted-foreground">Request storage and compute time, and see how long you have it.</p>
            </div>
            <Form action="/login" method="post" resetOnError={['password']}>
                {({ processing }) => (
                    <FieldGroup className="gap-5">
                        <Field name="login" label="Username or email" required>
                            {(control) => (
                                <Input
                                    {...control}
                                    autoComplete="username"
                                    autoCapitalize="none"
                                    spellCheck={false}
                                    autoFocus
                                />
                            )}
                        </Field>
                        <Field name="password" label="Password" required>
                            {(control) => <Input {...control} type="password" autoComplete="current-password" />}
                        </Field>
                        <CheckField name="remember" label="Keep me logged in" />
                        <Button type="submit" disabled={processing}>
                            Log in
                        </Button>
                        <Link href="/forgot-password" className="text-primary justify-self-start hover:underline">
                            Forgot your password?
                        </Link>
                    </FieldGroup>
                )}
            </Form>
        </GuestLayout>
    );
}

Login.layout = (page: ReactNode) => page;
