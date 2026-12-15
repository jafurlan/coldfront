// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { router } from '@inertiajs/react';
import DecisionButton from '@/ui/decision-button';
import { Button } from '@/ui/shadcn/button';

/** The buttons an administrator needs for a change request in this status. */
export default function ChangeDecision({ id, status }: { id: number; status: string }) {
    if (status === 'approved') {
        return (
            <Button
                size="sm"
                variant="outline"
                onClick={() =>
                    router.put(`/change-requests/${id}/status`, { status: 'approved' }, { preserveScroll: true })
                }
            >
                Apply again
            </Button>
        );
    }

    return status === 'requested' ? (
        <span className="inline-flex flex-wrap gap-2">
            <DecisionButton
                size="sm"
                label="Deny"
                question="Deny this change?"
                consequence="The allocation stays as it is. The requester can ask again."
                action={`/change-requests/${id}/status`}
                status="denied"
            />
            <DecisionButton
                size="sm"
                label="Approve change"
                question="Approve this change?"
                consequence="It takes effect as soon as the resource is updated."
                action={`/change-requests/${id}/status`}
                status="approved"
            />
        </span>
    ) : null;
}
