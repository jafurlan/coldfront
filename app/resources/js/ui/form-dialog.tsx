// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import Notice from '@/ui/notice';
import { Button } from '@/ui/shadcn/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/ui/shadcn/dialog';
import { FieldGroup } from '@/ui/shadcn/field';

type FormProps = ComponentProps<typeof Form<Record<string, string>>>;

/** A button that opens a form. The dialog closes once the server accepts it. */
export default function FormDialog({
    trigger,
    title,
    description,
    submit = title,
    destructive,
    children,
    ...form
}: {
    trigger: ReactNode;
    title: string;
    description?: ReactNode;
    submit?: string;
    destructive?: boolean;
    children: ReactNode;
} & Pick<FormProps, 'action' | 'method' | 'transform'>) {
    const [open, setOpen] = useState(false);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
                <Form<Record<string, string>>
                    {...form}
                    options={{ preserveScroll: true }}
                    onSuccess={() => setOpen(false)}
                >
                    {({ processing, errors }) => (
                        <>
                            <DialogHeader className="mb-5">
                                <DialogTitle>{title}</DialogTitle>
                                {description && <DialogDescription>{description}</DialogDescription>}
                            </DialogHeader>
                            {errors.rejection && <Notice tone="danger" title={errors.rejection} />}
                            <FieldGroup className="gap-5">{children}</FieldGroup>
                            <DialogFooter className="mt-6">
                                <DialogClose asChild>
                                    <Button type="button" variant="outline">
                                        Cancel
                                    </Button>
                                </DialogClose>
                                <Button
                                    type="submit"
                                    variant={destructive ? 'destructive' : 'default'}
                                    disabled={processing}
                                >
                                    {submit}
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </Form>
            </DialogContent>
        </Dialog>
    );
}
