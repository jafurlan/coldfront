// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import ConfirmButton from '@/ui/confirm-button';
import { Button } from '@/ui/shadcn/button';

/** The buttons an administrator needs for a change request in this status. */
export default function ChangeDecision({ id, status }: { id: number; status: string }) {
    const decide = (next: string) =>
        router.put(`/change-requests/${id}/status`, { status: next }, { preserveScroll: true });

    if (status === 'approved') {
        return (
            <Button size="sm" variant="outline" onClick={() => decide('approved')}>
                Apply again
            </Button>
        );
    }

    return status === 'requested' ? (
        <span className="inline-flex flex-wrap gap-2">
            <ConfirmButton
                size="sm"
                label="Deny"
                question="Deny this change?"
                consequence="The allocation stays as it is. The requester can ask again."
                onConfirm={() => decide('denied')}
            />
            <Button size="sm" onClick={() => decide('approved')}>
                Approve change
            </Button>
        </span>
    ) : null;
}
