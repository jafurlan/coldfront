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
            <CommentList discussion={discussion} />
        </Panel>
    );
}

const decisions = {
    approved: 'approved the request',
    denied: 'denied the request',
    revoked: 'revoked the allocation',
    change_approved: 'approved a change',
    change_denied: 'denied a change',
};

export function CommentList({ discussion }: { discussion: Discussion }) {
    return (
        <>
            {discussion.comments.length > 0 && (
                <ol className="mb-6 grid max-w-prose gap-5">
                    {discussion.comments.map((comment) => (
                        <li key={comment.id}>
                            <div className="flex min-h-6 flex-wrap items-center gap-x-2">
                                <span>
                                    <span className="font-medium">{comment.author}</span>
                                    {comment.decision && ` ${decisions[comment.decision]}`}
                                </span>
                                <time dateTime={comment.created_at} className="text-muted-foreground">
                                    {new Date(comment.created_at).toLocaleString()}
                                </time>
                                {comment.can_delete && (
                                    <ConfirmButton
                                        size="xs"
                                        variant="ghost"
                                        label="Delete"
                                        question={`Delete the comment by ${comment.author}?`}
                                        consequence="It disappears for everyone. You can't get it back."
                                        onConfirm={() =>
                                            router.delete(`/comments/${comment.id}`, { preserveScroll: true })
                                        }
                                    />
                                )}
                            </div>
                            <p className="break-words whitespace-pre-line">{comment.body}</p>
                        </li>
                    ))}
                </ol>
            )}
            <Form
                action={`/records/${discussion.type}/${discussion.id}/comments`}
                method="post"
                options={{ preserveScroll: true }}
                resetOnSuccess
                className="grid max-w-prose gap-2"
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
        </>
    );
}
