// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Head, Link } from '@inertiajs/react';
import { Fragment, type ReactNode } from 'react';
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbSeparator,
} from '@/ui/shadcn/breadcrumb';

export default function PageHeader({
    title,
    trail = [],
    status,
    context,
    children,
}: {
    title: string;
    /** The pages above this one, from the top down. */
    trail?: { label: string; href: string }[];
    /** Sits next to the title. */
    status?: ReactNode;
    context?: ReactNode;
    /** The page's actions. */
    children?: ReactNode;
}) {
    return (
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <Head title={title} />
            <div className="min-w-0">
                {trail.length > 0 && (
                    <Breadcrumb className="mb-1.5 print:hidden">
                        <BreadcrumbList>
                            {trail.map((page, index) => (
                                <Fragment key={page.href}>
                                    {index > 0 && <BreadcrumbSeparator />}
                                    <BreadcrumbItem>
                                        <BreadcrumbLink asChild>
                                            <Link href={page.href}>{page.label}</Link>
                                        </BreadcrumbLink>
                                    </BreadcrumbItem>
                                </Fragment>
                            ))}
                        </BreadcrumbList>
                    </Breadcrumb>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h1 className="text-3xl leading-tight font-semibold font-stretch-85% text-balance">{title}</h1>
                    {status}
                </div>
                {context && <div className="text-muted-foreground mt-1.5 max-w-prose">{context}</div>}
            </div>
            {children && <div className="flex flex-wrap items-center gap-2 print:hidden">{children}</div>}
        </header>
    );
}
