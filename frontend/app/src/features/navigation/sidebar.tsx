// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { ChevronIcon, LeavesAppIcon, PlusIcon, SearchIcon, Skeleton, cn } from '@coldfront/ui';

import { navigationQuery } from '../../api/queries.js';

import { fromNavigation, fromPlugins, type SidebarItem, type SidebarMenu } from './menus.js';
import { type PortedPath } from './routes.js';

const OPEN_SECTIONS_KEY = 'coldfront.nav.open';

function readOpenSections(): Record<string, boolean> | null {
  try {
    const raw = window.localStorage.getItem(OPEN_SECTIONS_KEY);
    return raw === null ? null : (JSON.parse(raw) as Record<string, boolean>);
  } catch {
    // Private windows and blocked site data both throw on access rather than returning null.
    return null;
  }
}

function writeOpenSections(value: Record<string, boolean>) {
  try {
    window.localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(value));
  } catch {
    // A remembered section is a convenience; losing it is not worth breaking navigation over.
  }
}

/** One destination. In-app when its page has landed, a full page load into Django otherwise. */
function ItemLink({
  item,
  currentPath,
  onNavigate,
}: {
  item: SidebarItem;
  currentPath: string;
  onNavigate: () => void;
}) {
  const path = item.path;
  const isActive = path !== null && currentPath.startsWith(path);

  const className = cn(
    'flex-1 truncate rounded-md px-2 py-1.5 text-[13.5px] outline-none',
    'hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring',
    isActive && 'bg-sidebar-accent font-medium text-foreground',
  );

  return (
    <li className="group/item flex items-center gap-0.5">
      {path === null ? (
        <a href={item.href} className={className} onClick={onNavigate}>
          {item.label}
        </a>
      ) : (
        <Link
          // Core routes are typed; a plugin's are only known once its bundle has registered, so
          // they are deliberately absent from the route tree's type. See plugins/routes.tsx.
          to={path as PortedPath}
          className={className}
          onClick={onNavigate}
          aria-current={isActive ? 'page' : undefined}
        >
          {item.label}
        </Link>
      )}

      {/*
        The strangler, made visible. Most destinations still leave the SPA for a server-rendered
        page, and a full page load with no warning reads as a bug. This mark and everything that
        computes it are deleted at cutover, when nothing leaves any more.
      */}
      {path === null && (
        <>
          <LeavesAppIcon className="size-3 shrink-0 text-muted-foreground/50" />
          <span className="sr-only">Opens the classic interface</span>
        </>
      )}

      {item.buttons.map((button) => (
        <a
          key={button.label}
          href={button.href}
          title={button.label}
          onClick={onNavigate}
          className={cn(
            'shrink-0 rounded-md p-1 text-muted-foreground outline-none',
            'hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
            // Thirty-six rows of identical + signs is a stripe of noise, so they stay out of the
            // way until wanted -- but never out of reach: focus reveals them, and a device with
            // no hover gets them permanently.
            'opacity-0 transition-opacity group-hover/item:opacity-100 focus-visible:opacity-100',
            '[@media(hover:none)]:opacity-100 motion-reduce:transition-none',
          )}
        >
          <PlusIcon className="size-3.5" />
          <span className="sr-only">{button.label}</span>
        </a>
      ))}
    </li>
  );
}

function MenuSection({
  menu,
  isOpen,
  onToggle,
  currentPath,
  onNavigate,
}: {
  menu: SidebarMenu;
  isOpen: boolean;
  onToggle: () => void;
  currentPath: string;
  onNavigate: () => void;
}) {
  const sectionId = `nav-${menu.name}`;

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        aria-controls={sectionId}
        className={cn(
          'flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-semibold',
          'text-sidebar-foreground outline-none hover:bg-sidebar-accent',
          'focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        <ChevronIcon
          className={cn(
            'size-3.5 shrink-0 text-muted-foreground transition-transform duration-150',
            'motion-reduce:transition-none',
            !isOpen && '-rotate-90',
          )}
        />
        {menu.label}
      </button>

      <div id={sectionId} hidden={!isOpen}>
        {menu.groups.map((group) => (
          <div key={group.label} className="mt-0.5 mb-2">
            <p className="px-2 py-1 pl-7 text-xs text-muted-foreground">{group.label}</p>
            {/* The rule ties a group's items together, which indentation alone does not. */}
            <ul className="ml-[1.15rem] border-l border-sidebar-border pl-1.5">
              {group.items.map((item) => (
                <ItemLink
                  key={item.label}
                  item={item}
                  currentPath={currentPath}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </li>
  );
}

/**
 * The navigation menus, as the server filtered them for this user.
 *
 * Everything here is data from `/api/navigation/` -- nothing about the menu structure is written
 * in the frontend, so a plugin that registers a menu appears without a rebuild.
 */
export function AppSidebar({ onNavigate = () => {} }: { onNavigate?: () => void }) {
  const nav = useQuery(navigationQuery());
  const currentPath = useRouterState({ select: (state) => state.location.pathname });
  const [filter, setFilter] = useState('');
  const [openOverrides, setOpenOverrides] = useState<Record<string, boolean> | null>(
    readOpenSections,
  );

  // Server menus first, then any a plugin registered in the browser: a React plugin's menu is
  // not in /api/navigation/, which only knows about the Django side.
  const menus = useMemo(
    () => [...fromNavigation(nav.data?.menus ?? []), ...fromPlugins()],
    [nav.data],
  );

  /**
   * Which section holds the page you are on. It is the one that opens on a first visit, in place
   * of the usual "first section, always" -- the useful default is the section you are already in.
   */
  const activeMenuName = useMemo(() => {
    for (const menu of menus) {
      for (const group of menu.groups) {
        for (const item of group.items) {
          if (item.path !== null && currentPath.startsWith(item.path)) {
            return menu.name;
          }
        }
      }
    }
    return null;
  }, [menus, currentPath]);

  const query = filter.trim().toLowerCase();

  const matches = useMemo(() => {
    if (query === '') {
      return null;
    }
    return menus
      .map((menu) => ({
        menu,
        items: menu.groups
          .flatMap((group) => group.items)
          .filter((item) => item.label.toLowerCase().includes(query)),
      }))
      .filter((match) => match.items.length > 0);
  }, [menus, query]);

  function toggle(name: string, isOpen: boolean) {
    const next = { ...(openOverrides ?? {}), [name]: !isOpen };
    setOpenOverrides(next);
    writeOpenSections(next);
  }

  return (
    <nav aria-label="Main" className="flex h-full flex-col gap-2 py-3">
      <div className="relative px-3">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter menu"
          aria-label="Filter menu"
          className={cn(
            'h-8 w-full rounded-md border border-sidebar-border bg-background pr-2 pl-7',
            'text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring',
          )}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3">
        {nav.isPending && (
          <div className="flex flex-col gap-2 pt-1">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <Skeleton key={row} className="h-7 w-full" />
            ))}
          </div>
        )}

        {nav.isError && (
          <p className="px-2 py-1 text-[13px] text-muted-foreground">
            The menu could not be loaded. Reload to try again.
          </p>
        )}

        {/*
          Filtering flattens everything: a match hidden inside a collapsed section would make the
          filter worse than scrolling. Groups fall away too -- when you are searching by name, the
          menu it belongs to is the only context that helps.
        */}
        {matches !== null ? (
          matches.length === 0 ? (
            <p className="px-2 py-1 text-[13px] text-muted-foreground">
              Nothing matches “{filter.trim()}”.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {matches.map(({ menu, items }) => (
                <li key={menu.name}>
                  <p className="px-2 py-1 text-xs text-muted-foreground">{menu.label}</p>
                  <ul>
                    {items.map((item) => (
                      <ItemLink
                        key={item.label}
                        item={item}
                        currentPath={currentPath}
                        onNavigate={onNavigate}
                      />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )
        ) : (
          <ul>
            {menus.map((menu) => {
              const isOpen = openOverrides?.[menu.name] ?? menu.name === activeMenuName;
              return (
                <MenuSection
                  key={menu.name}
                  menu={menu}
                  isOpen={isOpen}
                  onToggle={() => toggle(menu.name, isOpen)}
                  currentPath={currentPath}
                  onNavigate={onNavigate}
                />
              );
            })}
          </ul>
        )}
      </div>
    </nav>
  );
}
