// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

export interface User {
    id: number;
    name: string;
    username: string;
    email: string;
    is_admin: boolean;
    deactivated_at: string | null;
}

export interface FieldOption {
    value: string;
    label: string;
}

export interface FieldDefinition {
    name: string;
    label: string;
    help?: string;
    type: 'text' | 'integer' | 'boolean' | 'date' | 'select' | 'bytes' | 'money';
    required: boolean;
    options?: FieldOption[];
}

export type FieldValues = Record<string, string | number | boolean | null>;

export interface Entry {
    label: string;
    value: string;
}

export interface SlotComponent {
    component: string;
    props: Record<string, unknown>;
}

export type Slots = Partial<Record<'alerts' | 'main' | 'aside', SlotComponent[]>>;

export interface PluginScript {
    plugin: string;
    url: string;
}

export interface NavGroup {
    label: string;
    items: { label: string; url: string }[];
}

export interface SharedProps {
    name: string;
    user: User | null;
    nav: NavGroup[];
    plugins: PluginScript[];
    [key: string]: unknown;
}

export interface Tag {
    id: number;
    name: string;
    color: string;
}

export interface Discussion {
    type: string;
    id: number;
    comments: {
        id: number;
        author: string;
        body: string;
        /** What the author decided when they wrote this, or null for an ordinary comment. */
        decision: 'approved' | 'denied' | 'revoked' | 'change_approved' | 'change_denied' | null;
        created_at: string;
        can_delete: boolean;
    }[];
    tags: Tag[];
    choices: Tag[] | null;
}

export interface Tenant {
    id: number;
    parent_id: number | null;
    name: string;
    path: string;
    depth: number;
    projects_count: number;
    managers?: User[];
}

export interface Group {
    id: number;
    name: string;
    description: string | null;
}

export interface AllocationRow {
    id: number;
    project: string;
    resource: string;
    resource_type: string;
    available: boolean;
    status: string;
    starts_on: string | null;
    ends_on: string | null;
    tags?: Tag[];
}

export interface UsageRecord {
    recorded_on: string;
    used: number;
    allowance: number;
}

export interface Usage {
    label: string;
    unit: 'bytes' | 'cpu_hours';
    records: UsageRecord[];
    runs_out_on: string | null;
}

export interface PageLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface Paginated<T> {
    data: T[];
    links: PageLink[];
}

export interface Change {
    label: string;
    from: string;
    to: string;
}

export interface ChangeRequest {
    id: number;
    status: string;
    reason: string;
    requester: User;
    changes: Change[];
}

export interface AuditEntry {
    id: number;
    user: User | null;
    action: string;
    changes: Record<string, [unknown, unknown]>;
    created_at: string;
}

export interface Bar {
    label: string;
    tick: string;
    value: number;
    partial: boolean;
}

export interface Chart {
    title: string;
    caption: string;
    kind: 'columns' | 'area' | 'steps' | 'rows' | 'ring' | 'statuses';
    currency: string;
    bars: Bar[];
}
