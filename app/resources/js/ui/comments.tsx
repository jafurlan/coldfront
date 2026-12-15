// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, router } from '@inertiajs/react';
import type { Discussion } from '@/types';
import ConfirmButton from '@/ui/confirm-button';
import Field from '@/ui/field';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';
import { Textarea } from '@/ui/shadcn/textarea';

export default function Comments({ discussion }: { discussion: Discussion }) {
    return (
        <Panel title="Comments" className="print:hidden">
            {discussion.comments.length > 0 && (
                <ol className="mb-5 grid gap-4">
                    {discussion.comments.map((comment) => (
                        <li key={comment.id}>
                            <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4">
                                <p>
                                    <span className="font-medium">{comment.author}</span>{' '}
                                    <time dateTime={comment.created_at} className="text-muted-foreground">
                                        {new Date(comment.created_at).toLocaleString()}
                                    </time>
                                </p>
                                {comment.can_delete && (
                                    <ConfirmButton
                                        size="sm"
                                        label="Delete"
                                        confirm="Confirm delete"
                                        onConfirm={() =>
                                            router.delete(`/comments/${comment.id}`, { preserveScroll: true })
                                        }
                                    />
                                )}
                            </div>
                            <p className="max-w-prose break-words whitespace-pre-line">{comment.body}</p>
                        </li>
                    ))}
                </ol>
            )}
            <Form
                action={`/records/${discussion.type}/${discussion.id}/comments`}
                method="post"
                options={{ preserveScroll: true }}
                resetOnSuccess
                className="grid gap-2"
            >
                {({ processing }) => (
                    <>
                        <Field name="body" label="Add a comment" required>
                            {(control) => <Textarea {...control} />}
                        </Field>
                        <Button type="submit" variant="outline" className="justify-self-start" disabled={processing}>
                            Add comment
                        </Button>
                    </>
                )}
            </Form>
        </Panel>
    );
}
