// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Head, useForm, usePage } from '@inertiajs/react';
import { Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import Field from '@/ui/field';
import { Button } from '@/ui/shadcn/button';
import { Checkbox } from '@/ui/shadcn/checkbox';
import { Input } from '@/ui/shadcn/input';
import { Label } from '@/ui/shadcn/label';

export default function Login() {
    const { name } = usePage<SharedProps>().props;
    const form = useForm({ email: '', password: '', remember: false });

    return (
        <main className="mx-auto grid min-h-screen max-w-sm content-center gap-6 px-4">
            <Head title="Log in" />
            <h1 className="flex items-center gap-2 text-xl font-semibold">
                <Snowflake className="text-brand size-6" aria-hidden />
                Log in to {name}
            </h1>
            <form
                className="grid gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.post('/login', { onFinish: () => form.reset('password') });
                }}
            >
                <Field id="email" label="Email" error={form.errors.email} required>
                    <Input
                        id="email"
                        type="email"
                        autoComplete="username"
                        autoFocus
                        value={form.data.email}
                        aria-invalid={form.errors.email !== undefined}
                        onChange={(event) => form.setData('email', event.target.value)}
                    />
                </Field>
                <Field id="password" label="Password" error={form.errors.password} required>
                    <Input
                        id="password"
                        type="password"
                        autoComplete="current-password"
                        value={form.data.password}
                        aria-invalid={form.errors.password !== undefined}
                        onChange={(event) => form.setData('password', event.target.value)}
                    />
                </Field>
                <div className="flex items-center gap-2">
                    <Checkbox
                        id="remember"
                        checked={form.data.remember}
                        onCheckedChange={(checked) => form.setData('remember', checked === true)}
                    />
                    <Label htmlFor="remember">Keep me logged in</Label>
                </div>
                <Button type="submit" disabled={form.processing}>
                    Log in
                </Button>
            </form>
        </main>
    );
}

Login.layout = (page: ReactNode) => page;
