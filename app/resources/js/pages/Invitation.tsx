// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Head, Link, usePage } from '@inertiajs/react';
import { Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import Field from '@/ui/field';
import Notice from '@/ui/notice';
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
        <main className="mx-auto grid min-h-screen max-w-sm content-center gap-5 px-4 py-8">
            <Head title={`Join ${project}`} />
            <p className="flex items-center gap-2 font-semibold">
                <Snowflake className="text-brand size-5" aria-hidden />
                {props.name}
            </p>
            <div>
                <h1 className="text-xl font-semibold text-balance">Join {project}</h1>
                <p className="text-muted-foreground mt-1">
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
                                        name="password"
                                        label="Choose a password"
                                        help="At least 8 characters."
                                        required
                                    >
                                        {(control) => (
                                            <Input {...control} type="password" autoComplete="new-password" />
                                        )}
                                    </Field>
                                    <Field name="password_confirmation" label="Repeat the password" required>
                                        {(control) => (
                                            <Input {...control} type="password" autoComplete="new-password" />
                                        )}
                                    </Field>
                                </>
                            )}
                            <Button type="submit" disabled={processing}>
                                {state === 'register' ? 'Create account and join' : 'Accept invitation'}
                            </Button>
                        </>
                    )}
                </Form>
            )}
        </main>
    );
}

Invitation.layout = (page: ReactNode) => page;
