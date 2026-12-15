// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, usePage } from '@inertiajs/react';
import { LogOut, Search, Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SharedProps } from '@/types';
import Notice from '@/ui/notice';
import { Input } from '@/ui/shadcn/input';

export default function AppShell({ children }: { children: ReactNode }) {
    const { props, url } = usePage<SharedProps>();
    const path = url.split('?')[0];

    return (
        <div className="min-h-screen print:block md:grid md:grid-cols-[14rem_1fr]">
            <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border flex flex-col print:hidden gap-5 border-b p-4 md:sticky md:top-0 md:h-screen md:border-r md:border-b-0">
                <Link href="/" className="flex items-center gap-2 px-2 text-base font-semibold">
                    <Snowflake className="text-brand size-5" aria-hidden />
                    {props.name}
                </Link>
                {props.user && (
                    <Form action="/search" method="get" role="search" className="relative">
                        <Search
                            aria-hidden
                            className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
                        />
                        <Input
                            key={url}
                            type="search"
                            name="q"
                            aria-label="Search"
                            placeholder="Search"
                            defaultValue={
                                path === '/search' ? (new URLSearchParams(url.split('?')[1]).get('q') ?? '') : ''
                            }
                            className="bg-background pl-8"
                        />
                    </Form>
                )}
                <nav className="flex flex-1 flex-wrap gap-x-6 gap-y-4 md:min-h-0 md:flex-col md:flex-nowrap md:overflow-y-auto">
                    {props.nav.map((group) => (
                        <div key={group.label}>
                            {group.label && <p className="text-muted-foreground mb-1 px-2 text-xs">{group.label}</p>}
                            <ul>
                                {group.items.map((item) => {
                                    const target = new URL(item.url, 'http://localhost').pathname;
                                    const current = path === target || path.startsWith(`${target}/`);

                                    return (
                                        <li key={item.url}>
                                            <Link
                                                href={item.url}
                                                aria-current={current ? 'page' : undefined}
                                                className={cn(
                                                    'hover:bg-sidebar-accent block rounded-md px-2 py-1.5',
                                                    current &&
                                                        'bg-sidebar-accent text-sidebar-accent-foreground font-medium',
                                                )}
                                            >
                                                {item.label}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </nav>
                {props.user && (
                    <div className="flex items-center justify-between gap-2 px-2">
                        <span className="min-w-0 truncate" title={props.user.email}>
                            {props.user.name}
                        </span>
                        <Link
                            href="/logout"
                            method="post"
                            as="button"
                            aria-label="Log out"
                            className="hover:bg-sidebar-accent rounded-md p-1.5"
                        >
                            <LogOut className="size-4" aria-hidden />
                        </Link>
                    </div>
                )}
            </aside>
            <main className="w-full max-w-6xl min-w-0 px-4 py-6 md:px-8">
                {props.errors?.rejection && <Notice tone="danger" title={props.errors.rejection} />}
                {children}
            </main>
        </div>
    );
}
