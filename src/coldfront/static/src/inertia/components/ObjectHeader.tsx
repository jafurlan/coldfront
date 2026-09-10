// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Fragment, type ReactNode } from 'react';
import { Link } from '@inertiajs/react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../ui/shadcn/breadcrumb';
import { Tabs, TabsList, TabsTrigger } from '../ui/shadcn/tabs';
import type { BreadcrumbProps, ObjectProps, TabProps } from '../types';

/**
 * Breadcrumbs, title and tab strip: the chrome shared by every page *about one object*.
 *
 * In the Django UI the record page and each child-object tab both extend `generic/object.html`,
 * so they cannot drift apart. This is that relationship expressed in React -- without it the
 * Users tab and the record page would be two hand-maintained copies of the same header.
 */
export function ObjectHeader({
  object,
  breadcrumbs,
  tabs,
  children,
}: {
  object: ObjectProps;
  breadcrumbs: BreadcrumbProps[];
  /** The whole strip, the object's own page included, already marked and ordered by the server. */
  tabs: TabProps[];
  /** The header's action area, to the right of the title. */
  children?: ReactNode;
}) {
  // The server marks the current tab, so the strip never guesses from the URL. A tab can be
  // hidden while still reachable -- Project's Invites tab appears only when invites are pending
  // -- and then nothing is marked, which is correct: no tab is highlighted.
  const activeTab = tabs.find((tab) => tab.is_active)?.name ?? '';

  return (
    <>
      <Breadcrumb className="mb-2">
        <BreadcrumbList className="text-xs">
          {breadcrumbs.map((crumb, index) => (
            // BreadcrumbSeparator renders its own <li>, so it has to be a sibling of the item
            // rather than a child of it -- nesting the two produces invalid list markup.
            <Fragment key={index}>
              <BreadcrumbItem>
                {crumb.url ? (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.url} className="capitalize">
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                ) : (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
              {index < breadcrumbs.length - 1 ? <BreadcrumbSeparator /> : null}
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight">
            {object.display}
          </h1>
          {/* Mono for the record number: it is a machine-assigned string that operators read
              aloud, quote in tickets and retype, which is the only job mono has here. */}
          {object.id != null ? (
            <span className="text-muted-foreground/70 font-mono text-xs">
              #{String(object.id)}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      </div>

      <Tabs value={activeTab} className="mb-4">
        <TabsList>
          {tabs.map((tab) => {
            const label = (
              <>
                {tab.label}
                {tab.badge ? (
                  <span className="text-muted-foreground ml-1.5 text-xs tabular-nums">
                    {tab.badge}
                  </span>
                ) : null}
              </>
            );
            return (
              <TabsTrigger
                key={tab.name}
                value={tab.name}
                asChild={!tab.is_active}
              >
                {tab.is_active ? (
                  label
                ) : tab.inertia ? (
                  // A React target can be visited client-side: no reload, and the shell,
                  // sidebar and scroll position survive.
                  <Link href={tab.url}>{label}</Link>
                ) : (
                  // Still a Django template page -- the changelog and comments tabs are plain
                  // Django Views. Inertia's client rejects an HTML response, so these must be
                  // ordinary navigations until those views are migrated too.
                  <a href={tab.url}>{label}</a>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>
    </>
  );
}
