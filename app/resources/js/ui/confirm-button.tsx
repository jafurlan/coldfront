// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/ui/shadcn/alert-dialog';
import { Button } from '@/ui/shadcn/button';

/** A button that asks before it does something that is hard to undo. */
export default function ConfirmButton({
    label,
    question,
    consequence,
    confirm = label,
    size,
    variant = 'outline',
    onConfirm,
}: {
    label: string;
    /** Names the record, such as "Remove Sam Student?". */
    question: string;
    consequence: string;
    /** The button that goes ahead. It says the same as label unless you set it. */
    confirm?: string;
    size?: ComponentProps<typeof Button>['size'];
    variant?: ComponentProps<typeof Button>['variant'];
    onConfirm: () => void;
}) {
    return (
        <AlertDialog>
            <AlertDialogTrigger asChild>
                <Button size={size} variant={variant}>
                    {label}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{question}</AlertDialogTitle>
                    <AlertDialogDescription>{consequence}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={onConfirm}>
                        {confirm}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
