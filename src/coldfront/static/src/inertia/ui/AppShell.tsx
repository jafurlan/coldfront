// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Fragment, useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { ChevronDown } from 'lucide-react';
import { Slot } from '../components/Slot';
import { Alert, AlertDescription } from './shadcn/alert';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from './shadcn/collapsible';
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
  SidebarRail,
  SidebarTrigger,
} from './shadcn/sidebar';
import { cn } from '../lib/utils';
import type { NavMenu, PageWithFlash, SharedProps } from '../types';

/** Django message levels -> the Alert variants shadcn ships. */
const ALERT_VARIANT: Record<string, 'default' | 'destructive'> = {
  error: 'destructive',
};

/** Sections the user has explicitly opened or closed, as `{ [menu label]: open }`. */
const SECTIONS_KEY = 'sidebar_sections';

/** The cookie SidebarProvider writes on toggle. It never reads it back; see `sidebarDefaultOpen`. */
const SIDEBAR_COOKIE = 'sidebar_state';

function readSections(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(SECTIONS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    // Blocked or corrupt storage is a lost convenience, not a reason to fail to render a nav.
    return {};
  }
}

function writeSections(sections: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(SECTIONS_KEY, JSON.stringify(sections));
  } catch {
    // As above: the sidebar still works, it just forgets.
  }
}

/**
 * Whether the sidebar itself starts expanded.
 *
 * `SidebarProvider` persists its state to a cookie on every toggle but only ever reads
 * `defaultOpen`, so without seeding it here a collapsed sidebar springs back open on each
 * full page load.
 */
function sidebarDefaultOpen(): boolean {
  return !document.cookie.split('; ').includes(`${SIDEBAR_COOKIE}=false`);
}

/**
 * Whether `menu` contains the page being viewed.
 *
 * `serialize_nav` marks an item active only on an exact URL match, so detail pages have no
 * active item at all. For choosing which section to open we also accept a prefix match, and
 * skip "/" because it would match every page.
 */
function containsCurrent(menu: NavMenu, url: string): boolean {
  return menu.groups.some((group) =>
    group.items.some(
      (item) => item.active || (item.url.length > 1 && url.startsWith(item.url))
    )
  );
}

function Flash() {
  // Not usePage().props.flash -- the adapter puts flash on the page object itself.
  const page = usePage<SharedProps>() as unknown as PageWithFlash;
  const messages = page.flash?.messages ?? [];
  if (!messages.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {messages.map((m, i) => (
        <Alert key={i} variant={ALERT_VARIANT[m.level] ?? 'default'}>
          <AlertDescription>{m.message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
}

/** One top-level menu, rendered as shadcn's collapsible `SidebarGroup`. */
function NavSection({
  menu,
  open,
  onOpenChange,
}: {
  menu: NavMenu;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
      className="group/collapsible"
    >
      <SidebarGroup>
        <SidebarGroupLabel
          asChild
          className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <CollapsibleTrigger>
            <SidebarMenuButton>
              <i className={cn(menu.icon, 'fa-fw mr-2')} aria-hidden="true" />
              <span>{menu.label}</span>
              <ChevronDown className="ml-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
            </SidebarMenuButton>
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent>
          <SidebarGroupContent>
            {menu.groups.map((group) => (
              <Fragment key={group.label}>
                {group.label ? (
                  <div className="text-sidebar-foreground/55 px-2 pt-3 pb-0.5 text-xs font-medium">
                    {group.label}
                  </div>
                ) : null}
                <SidebarMenu>
                  {group.items.map((item) => (
                    <SidebarMenuItem key={item.url}>
                      <SidebarMenuButton
                        asChild
                        isActive={item.active}
                        // The menu-button variants reserve pr-8 for a single action; widen it
                        // when an item carries more than one so the label cannot run underneath.
                        className={
                          item.buttons.length > 1
                            ? 'group-has-data-[sidebar=menu-action]/menu-item:pr-14'
                            : undefined
                        }
                      >
                        <Link href={item.url}>{item.label}</Link>
                      </SidebarMenuButton>
                      {item.buttons.map((button, index) => (
                        <SidebarMenuAction
                          key={button.url}
                          asChild
                          showOnHover
                          // SidebarMenuAction is one absolutely-positioned slot, but ColdFront
                          // serializes a list of buttons. The offset is per-index runtime data,
                          // so it cannot be a Tailwind class: the JIT only emits utilities it
                          // can see as literal strings at build time.
                          style={{ right: `calc(0.25rem + ${index} * 1.5rem)` }}
                        >
                          <Link href={button.url} title={button.title}>
                            <i className={cn(button.icon)} aria-hidden="true" />
                            <span className="sr-only">{button.title}</span>
                          </Link>
                        </SidebarMenuAction>
                      ))}
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </Fragment>
            ))}
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

function AppSidebar() {
  const page = usePage<SharedProps>();
  const { nav, site } = page.props;
  const [sections, setSections] = useState(readSections);

  const setOpen = useCallback((label: string, open: boolean) => {
    setSections((previous) => {
      const next = { ...previous, [label]: open };
      writeSections(next);
      return next;
    });
  }, []);

  return (
    <Sidebar>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg">
              <Link href="/">
                <i
                  className="fa-solid fa-snowflake fa-xl fa-fw text-brand"
                  aria-hidden="true"
                />
                <span className="text-base font-semibold">ColdFront</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {nav.map((menu) => (
          <NavSection
            key={menu.label}
            menu={menu}
            // An explicit choice wins; failing that, open the section holding the current page.
            open={sections[menu.label] ?? containsCurrent(menu, page.url)}
            onOpenChange={(open) => setOpen(menu.label, open)}
          />
        ))}
      </SidebarContent>
      <SidebarFooter>
        <span className="text-sidebar-foreground/55 px-2 text-xs tabular-nums">
          ColdFront {site.version}
        </span>
      </SidebarFooter>
      {/* Click or drag the sidebar's edge to toggle it, as well as the header trigger. */}
      <SidebarRail />
    </Sidebar>
  );
}

/**
 * Sign out.
 *
 * A native form post rather than an Inertia visit: Django's LogoutView answers with a redirect to
 * a page that is not an Inertia response, which the client would refuse. The form gives it the
 * full-page navigation it expects, and carries the CSRF token the way a Django form does.
 */
function LogoutButton() {
  return (
    <form method="post" action="/logout/">
      <input
        type="hidden"
        name="csrfmiddlewaretoken"
        value={document.cookie.match(/(?:^|;\s*)csrftoken=([^;]*)/)?.[1] ?? ''}
      />
      <button
        type="submit"
        className="text-muted-foreground hover:text-foreground text-xs transition-colors"
      >
        Log out
      </button>
    </form>
  );
}

function Topbar() {
  const { auth } = usePage<SharedProps>().props;
  return (
    // Sticky: these tables run to hundreds of rows, and the sidebar toggle and the identity of
    // the signed-in account should not require scrolling back to the top to reach or check.
    <header className="bg-background sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="size-7" />
      <div className="ml-auto flex items-center gap-3">
        <Slot name="navbar" />
        <span className="text-muted-foreground text-xs">
          {auth.user ? auth.user.display : 'Anonymous'}
        </span>
        {auth.user ? <LogoutButton /> : null}
      </div>
    </header>
  );
}

/** Persistent layout: survives Inertia navigations, so sidebar state is not rebuilt per page. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider defaultOpen={sidebarDefaultOpen()}>
      <AppSidebar />
      <SidebarInset>
        <Topbar />
        <main className="flex-1 px-6 py-5">
          <Slot name="head" />
          <Flash />
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
