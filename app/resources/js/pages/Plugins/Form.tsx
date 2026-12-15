// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { useForm } from '@inertiajs/react';
import type { FieldDefinition, FieldValues } from '@/types';
import DynamicFields from '@/ui/dynamic-fields';
import PageHeader from '@/ui/page-header';
import Panel from '@/ui/panel';
import { Button } from '@/ui/shadcn/button';

interface Props {
    title: string;
    action: string;
    fields: FieldDefinition[];
    values: FieldValues;
}

export default function Form({ title, action, fields, values }: Props) {
    const form = useForm({ values });

    return (
        <>
            <PageHeader title={title} />
            <Panel className="max-w-2xl">
                <form
                    className="grid gap-4 py-1"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.put(action);
                    }}
                >
                    <DynamicFields
                        prefix="values"
                        fields={fields}
                        values={form.data.values}
                        errors={form.errors}
                        onChange={(next) => form.setData('values', next)}
                    />
                    <div className="flex items-center gap-3">
                        <Button type="submit" disabled={form.processing}>
                            Save settings
                        </Button>
                        {form.recentlySuccessful && (
                            <p role="status" className="text-muted-foreground">
                                Saved.
                            </p>
                        )}
                    </div>
                </form>
            </Panel>
        </>
    );
}
