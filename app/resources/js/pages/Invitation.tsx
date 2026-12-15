// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import Field from '@/ui/field';
import GuestLayout from '@/ui/guest-layout';
import Notice from '@/ui/notice';
import PasswordFields from '@/ui/password-fields';
import { Button } from '@/ui/shadcn/button';
import { Input } from '@/ui/shadcn/input';

interface Props {
    invitation: { id: number; email: string };
    project: string;
    inviter: string;
    state: 'closed' | 'accept' | 'log_in' | 'register' | 'other_account';
}

export default function Invitation({ invitation, project, inviter, state }: Props) {
    const { props, url } = usePage<SharedProps>();

    return (
        <GuestLayout title={`Join ${project}`}>
            <div>
                <h1 className="text-3xl leading-tight font-semibold font-stretch-85% text-balance">Join {project}</h1>
                <p className="text-muted-foreground mt-1.5">
                    {inviter} invited {invitation.email} to this project.
                </p>
            </div>
            {props.errors?.rejection && <Notice tone="danger" title={props.errors.rejection} />}
            {state === 'closed' && (
                <Notice
                    title="This invitation is no longer valid"
                    message={`It was used already or ran out. Ask ${inviter} for a new one.`}
                />
            )}
            {state === 'log_in' && (
                <Button asChild>
                    <Link href={`/invitations/${invitation.id}/resume`}>Log in to accept</Link>
                </Button>
            )}
            {state === 'other_account' && (
                <>
                    <p>You are logged in as {props.user?.email}. Log out, then open the link in the email again.</p>
                    <Button variant="outline" asChild>
                        <Link href="/logout" method="post" as="button">
                            Log out
                        </Link>
                    </Button>
                </>
            )}
            {(state === 'accept' || state === 'register') && (
                <Form action={url} method="post" className="grid gap-4">
                    {({ processing }) => (
                        <>
                            {state === 'register' && (
                                <>
                                    <Field name="name" label="Your name" required>
                                        {(control) => <Input {...control} autoComplete="name" />}
                                    </Field>
                                    <Field
                                        name="username"
                                        label="Username"
                                        help="Your login name here and on clusters. Letters, digits, dots, dashes and underscores."
                                        required
                                    >
                                        {(control) => (
                                            <Input
                                                {...control}
                                                autoComplete="username"
                                                autoCapitalize="none"
                                                spellCheck={false}
                                                className="font-mono"
                                                defaultValue={invitation.email
                                                    .split('@')[0]
                                                    .replace(/[^a-z0-9._-]/gi, '')}
                                            />
                                        )}
                                    </Field>
                                    <PasswordFields />
                                </>
                            )}
                            <Button type="submit" disabled={processing}>
                                {state === 'register' ? 'Create account and join' : 'Accept invitation'}
                            </Button>
                        </>
                    )}
                </Form>
            )}
        </GuestLayout>
    );
}

Invitation.layout = (page: ReactNode) => page;
