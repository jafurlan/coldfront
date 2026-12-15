// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import GuestLayout from '@/ui/guest-layout';
import Notice from '@/ui/notice';
import PasswordFields from '@/ui/password-fields';
import { Button } from '@/ui/shadcn/button';

interface Props {
    token: string;
    email: string;
    /** False when the link ran out or was used already. */
    valid: boolean;
}

export default function ResetPassword({ token, email, valid }: Props) {
    return (
        <GuestLayout title="Choose a password">
            <div className="grid gap-1.5">
                <h1 className="text-3xl leading-tight font-semibold font-stretch-85%">Choose a password</h1>
                {valid && <p className="text-muted-foreground">For the account of {email}.</p>}
            </div>
            {valid ? (
                <Form
                    action="/reset-password"
                    method="post"
                    transform={(data) => ({ ...data, token, email })}
                    className="grid gap-5"
                >
                    {({ processing, errors }) => (
                        <>
                            {errors.email && <Notice tone="danger" title={errors.email} />}
                            <PasswordFields />
                            <Button type="submit" disabled={processing}>
                                Save password and log in
                            </Button>
                        </>
                    )}
                </Form>
            ) : (
                <>
                    <Notice
                        title="This link no longer works"
                        message="It ran out, or you used it already. Ask for a new one."
                    />
                    <Button asChild>
                        <Link href="/forgot-password">Get a new link</Link>
                    </Button>
                </>
            )}
        </GuestLayout>
    );
}

ResetPassword.layout = (page: ReactNode) => page;
