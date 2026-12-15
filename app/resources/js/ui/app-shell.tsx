// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Form, Link, usePage } from '@inertiajs/react';
import { LogOut, Search, Snowflake } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '@/types';
import Notice from '@/ui/notice';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/ui/shadcn/input-group';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuAction,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarProvider,
    SidebarTrigger,
    useSidebar,
} from '@/ui/shadcn/sidebar';

export default function AppShell({ children }: { children: ReactNode }) {
    const { name, errors } = usePage<SharedProps>().props;

    return (
        // The menu always shows on wide screens. On narrow ones the trigger opens it in a sheet.
        <SidebarProvider open className="print:block">
            <div className="contents print:hidden">
                <Navigation />
            </div>
            <SidebarInset className="min-w-0">
                <header className="bg-sidebar flex items-center gap-2 border-b px-3 py-2 md:hidden print:hidden">
                    <SidebarTrigger />
                    <Link href="/" className="font-semibold">
                        {name}
                    </Link>
                </header>
                <div className="w-full max-w-6xl px-4 py-6 md:px-10 md:py-9">
                    {errors?.rejection && (
                        <div className="sticky top-3 z-20">
                            <Notice tone="danger" title={errors.rejection} />
                        </div>
                    )}
                    {children}
                </div>
            </SidebarInset>
        </SidebarProvider>
    );
}

function Navigation() {
    const { props, url } = usePage<SharedProps>();
    const { setOpenMobile } = useSidebar();
    const [path, query] = url.split('?');
    const close = () => setOpenMobile(false);

    return (
        <Sidebar>
            <SidebarHeader className="gap-3 p-3">
                <Link href="/" onClick={close} className="flex items-center gap-2 px-2 pt-1 text-base font-semibold">
                    <Snowflake className="text-brand size-5" aria-hidden />
                    {props.name}
                </Link>
                {props.user && (
                    <Form action="/search" method="get" role="search" onSuccess={close}>
                        <InputGroup className="bg-background">
                            <InputGroupInput
                                key={url}
                                type="search"
                                name="q"
                                aria-label="Search"
                                placeholder="Search"
                                defaultValue={path === '/search' ? (new URLSearchParams(query).get('q') ?? '') : ''}
                            />
                            <InputGroupAddon>
                                <Search aria-hidden />
                            </InputGroupAddon>
                        </InputGroup>
                    </Form>
                )}
            </SidebarHeader>
            <SidebarContent>
                {props.nav.map((group) => (
                    <SidebarGroup key={group.label} className="px-3 py-1.5">
                        {group.label && <SidebarGroupLabel>{group.label}</SidebarGroupLabel>}
                        <SidebarGroupContent>
                            <SidebarMenu className="gap-0.5">
                                {group.items.map((item) => {
                                    const target = new URL(item.url, 'http://localhost').pathname;
                                    const current = path === target || path.startsWith(`${target}/`);

                                    return (
                                        <SidebarMenuItem key={item.url}>
                                            <SidebarMenuButton asChild isActive={current}>
                                                <Link
                                                    href={item.url}
                                                    onClick={close}
                                                    aria-current={current ? 'page' : undefined}
                                                >
                                                    {item.label}
                                                </Link>
                                            </SidebarMenuButton>
                                        </SidebarMenuItem>
                                    );
                                })}
                            </SidebarMenu>
                        </SidebarGroupContent>
                    </SidebarGroup>
                ))}
            </SidebarContent>
            {props.user && (
                <SidebarFooter className="border-sidebar-border border-t p-3">
                    <SidebarMenu>
                        <SidebarMenuItem className="px-2 py-1">
                            <p className="truncate pr-8 font-medium">{props.user.name}</p>
                            <p className="text-muted-foreground truncate pr-8 text-xs">{props.user.email}</p>
                            <SidebarMenuAction asChild className="top-2.5">
                                <Link href="/logout" method="post" as="button" aria-label="Log out" title="Log out">
                                    <LogOut aria-hidden />
                                </Link>
                            </SidebarMenuAction>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
            )}
        </Sidebar>
    );
}
