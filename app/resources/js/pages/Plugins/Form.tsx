// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form } from '@inertiajs/react';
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

export default function PluginForm({ title, action, fields, values }: Props) {
    return (
        <>
            <PageHeader title={title} />
            <Panel className="max-w-2xl">
                <Form action={action} method="put" className="grid gap-4 py-1">
                    {({ processing, recentlySuccessful }) => (
                        <>
                            <DynamicFields prefix="values" fields={fields} values={values} />
                            <div className="flex items-center gap-3">
                                <Button type="submit" disabled={processing}>
                                    Save settings
                                </Button>
                                {recentlySuccessful && (
                                    <p role="status" className="text-muted-foreground">
                                        Saved.
                                    </p>
                                )}
                            </div>
                        </>
                    )}
                </Form>
            </Panel>
        </>
    );
}
