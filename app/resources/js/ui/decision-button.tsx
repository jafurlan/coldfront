// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';
import Field from '@/ui/field';
import FormDialog from '@/ui/form-dialog';
import { Button } from '@/ui/shadcn/button';
import { Textarea } from '@/ui/shadcn/textarea';

/** A button that sets a status, after asking for an optional comment. */
export default function DecisionButton({
    label,
    question,
    consequence,
    action,
    status,
    size,
}: {
    label: string;
    question: string;
    consequence: string;
    action: string;
    status: 'approved' | 'denied' | 'revoked';
    size?: ComponentProps<typeof Button>['size'];
}) {
    const approves = status === 'approved';

    return (
        <FormDialog
            trigger={
                <Button size={size} variant={approves ? 'default' : 'outline'}>
                    {label}
                </Button>
            }
            title={question}
            description={consequence}
            submit={label}
            destructive={!approves}
            action={action}
            method="put"
            transform={(data) => ({ ...data, status })}
        >
            <Field
                name="comment"
                label="Comment"
                help="Goes in the email about your decision, and stays with the allocation."
            >
                {(control) => <Textarea {...control} maxLength={5000} />}
            </Field>
        </FormDialog>
    );
}
