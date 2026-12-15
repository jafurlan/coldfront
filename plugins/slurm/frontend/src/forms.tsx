// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { CheckField, Field, Input } from '@coldfront/ui';

export interface Partition {
    id: number;
    name: string;
    nodes: number;
    max_hours: number;
    up: boolean;
}

/** A Slurm QOS. */
export interface Level {
    id: number;
    name: string;
    description: string;
}

function NameField({ help, value }: { help: string; value?: string }) {
    return (
        <Field name="name" label="Name" help={help} required>
            {(control) => (
                <Input
                    {...control}
                    autoCapitalize="none"
                    spellCheck={false}
                    className="font-mono"
                    defaultValue={value}
                />
            )}
        </Field>
    );
}

export function ClusterFields({ cluster }: { cluster?: { name: string } }) {
    return <NameField help="The ClusterName in slurm.conf." value={cluster?.name} />;
}

export function PartitionFields({ partition }: { partition?: Partition }) {
    return (
        <>
            <NameField help="The PartitionName in slurm.conf." value={partition?.name} />
            <Field name="nodes" label="Nodes" required>
                {(control) => <Input {...control} type="number" min={1} defaultValue={partition?.nodes} />}
            </Field>
            <Field name="max_hours" label="Longest job" help="In hours." required>
                {(control) => <Input {...control} type="number" min={1} defaultValue={partition?.max_hours} />}
            </Field>
            <CheckField name="up" label="Up, so people can request it" defaultChecked={partition?.up ?? true} />
        </>
    );
}

export function LevelFields({ level }: { level?: Level }) {
    return (
        <>
            <Field name="description" label="Label" help="What people see when they choose." required>
                {(control) => <Input {...control} defaultValue={level?.description} />}
            </Field>
            <NameField help="The name of the QOS in Slurm." value={level?.name} />
        </>
    );
}
