// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import type { ComponentProps } from 'react';
import type { Tenant } from '@/types';
import NativeSelect from '@/ui/native-select';

export default function TenantSelect({
    tenants,
    ...props
}: { tenants: Tenant[] } & Omit<ComponentProps<typeof NativeSelect>, 'options'>) {
    return (
        <NativeSelect
            {...props}
            options={tenants.map((tenant) => ({ value: String(tenant.id), label: tenant.path }))}
        />
    );
}
