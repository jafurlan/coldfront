// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import Field from '@/ui/field';
import GuestLayout from '@/ui/guest-layout';
import Notice from '@/ui/notice';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';

export default function ForgotPassword() {
    return (
        <GuestLayout title="Choose a new password">
            <div className="grid gap-1.5">
                <h1 className="text-3xl leading-tight font-semibold font-stretch-85%">Choose a new password</h1>
                <p className="text-muted-foreground">We email you a link that works for an hour.</p>
            </div>
            <Form action="/forgot-password" method="post" className="grid gap-5">
                {({ processing, wasSuccessful }) => (
                    <>
                        {wasSuccessful && (
                            <div role="status">
                                <Notice
                                    title="Check your email"
                                    message="If the address has an account, the link is on its way. You can ask for another one after a minute."
                                />
                            </div>
                        )}
                        <Field name="email" label="Email" required>
                            {(control) => <Input {...control} type="email" autoComplete="email" autoFocus />}
                        </Field>
                        <Button type="submit" disabled={processing}>
                            Email a link
                        </Button>
                        <Link href="/login" className="text-primary justify-self-start hover:underline">
                            Back to the login page
                        </Link>
                    </>
                )}
            </Form>
        </GuestLayout>
    );
}

ForgotPassword.layout = (page: ReactNode) => page;
