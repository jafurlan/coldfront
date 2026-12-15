// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Button, Meter, Panel } from '@coldfront/ui';
import { useState } from 'react';

interface Props {
    cluster: string;
    account: string;
    partition: string;
    qos: string;
    usedHours: number;
    hours: number;
}

export default function AccountCard({ cluster, account, partition, qos, usedHours, hours }: Props) {
    const [copied, setCopied] = useState(false);
    const options = [`--account=${account}`, partition && `--partition=${partition}`, qos && `--qos=${qos}`].filter(
        Boolean,
    );

    return (
        <Panel title="CPU time">
            <p className="mb-2 tabular-nums">
                {usedHours.toLocaleString()} of {hours.toLocaleString()} hours used
            </p>
            <Meter label="CPU hours used" percent={(usedHours / hours) * 100} />
            <p className="text-muted-foreground mt-4 mb-1">Submit jobs on {cluster} with</p>
            <code className="bg-muted block rounded-sm px-2 py-1.5 font-mono text-xs break-words">
                {options.map((option) => (
                    <span key={option} className="block">
                        {option}
                    </span>
                ))}
            </code>
            <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => {
                    void navigator.clipboard.writeText(options.join(' ')).then(() => setCopied(true));
                }}
            >
                {copied ? 'Copied' : 'Copy options'}
            </Button>
        </Panel>
    );
}
