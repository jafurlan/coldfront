// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { ObjectHeader } from '../../components/ObjectHeader';
import { Slot, useHasSlot } from '../../components/Slot';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/shadcn/button';
import { cn } from '../../lib/utils';
import type {
  ActionProps,
  BreadcrumbProps,
  ModelProps,
  ObjectProps,
  TabProps,
} from '../../types';

/** Keys the header already shows, so the attribute list does not repeat them. */
const HEADER_KEYS = new Set(['id', 'url', 'display', 'display_url']);

/**
 * "service_units" -> "Service units"; "storage quota" -> "Storage quota".
 *
 * Sentence case, not Title Case: these are serializer field names and Django verbose names, and
 * capitalising every word turns "is_locked" into "Is Locked", which reads like a schema dump
 * rather than an interface.
 */
function humanize(key: string): string {
  const words = key.replace(/_/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function Value({ value }: { value: unknown }) {
  if (value == null || value === '')
    return <span className="text-muted-foreground/60">&mdash;</span>;
  if (typeof value === 'boolean') return <>{value ? 'Yes' : 'No'}</>;
  if (Array.isArray(value))
    return <>{value.map((item) => renderScalar(item)).join(', ')}</>;
  if (typeof value === 'object') {
    const nested = value as Record<string, unknown>;
    const label = String(
      nested.display ?? nested.name ?? JSON.stringify(value)
    );
    return nested.display_url ? (
      <Link
        href={String(nested.display_url)}
        className="decoration-border hover:decoration-primary hover:text-primary underline decoration-1 underline-offset-4 transition-colors"
      >
        {label}
      </Link>
    ) : (
      <>{label}</>
    );
  }
  return <>{String(value)}</>;
}

function renderScalar(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'object') {
    const nested = value as Record<string, unknown>;
    return String(nested.display ?? nested.name ?? JSON.stringify(value));
  }
  return String(value);
}

/**
 * The generic object-detail page.
 *
 * The object arrives already serialized by the model's REST API serializer, so a model with an
 * API gets a readable detail page for free -- and there is only one definition of what the object
 * looks like as JSON rather than a second one that drifts from the API.
 *
 * It also serves the tabs that show a *related* record -- an allocation's storage quota, its
 * Slurm association -- where the header belongs to the page's object and the card beneath it
 * does not. Those pages differ from this one by two props, which is why they need no component.
 */
export default function GenericDetail({
  object,
  actions,
  tabs,
  breadcrumbs,
  transitions,
  extra_actions,
  record,
  model,
}: {
  object: ObjectProps;
  actions: ActionProps[];
  tabs: TabProps[];
  breadcrumbs: BreadcrumbProps[];
  transitions?: ActionProps[];
  /**
   * Page-specific buttons a view contributed, the data form of the `extra_controls` template
   * block. They lead the default actions, as they do in `generic/object.html`.
   */
  extra_actions?: ActionProps[];
  /**
   * The record this page is about, when that is not the page's own object.
   *
   * `null` means the tab exists but the record does not -- an allocation with no storage quota
   * -- and `undefined` means this is an ordinary detail page. Those are different answers and
   * the page gives different answers back, so the distinction is load-bearing.
   */
  record?: ObjectProps | null;
  /** The record's model. It is what names the card and says what is missing when there is none. */
  model?: ModelProps;
}) {
  // A related-record tab sends `record` even when there is nothing to show, so it is the key's
  // presence rather than its truthiness that says which of the two pages this is.
  const subject = record === undefined ? object : record;
  const hasAside = useHasSlot('right_page');
  const attributes = subject
    ? Object.entries(subject).filter(([key]) => !HEADER_KEYS.has(key))
    : [];

  return (
    <>
      <ObjectHeader object={object} breadcrumbs={breadcrumbs} tabs={tabs}>
        {/* Workflow transitions move the record's state, so they lead the action group. */}
        {(transitions ?? []).map((action) => (
          <Button key={action.name} size="sm" asChild>
            <a href={action.url}>{action.label}</a>
          </Button>
        ))}
        {(extra_actions ?? []).map((action) => (
          <Button key={action.name} size="sm" variant="outline" asChild>
            <a href={action.url}>{action.label}</a>
          </Button>
        ))}
        {actions.map((action) => (
          <Button key={action.name} size="sm" variant="outline" asChild>
            <Link href={action.url}>{action.label}</Link>
          </Button>
        ))}
        <Slot name="buttons" />
      </ObjectHeader>

      <Slot name="alerts" />

      <div
        className={cn(
          'grid items-start gap-4',
          // The aside only earns a column when a plugin has actually filled it; otherwise the
          // record spreads across the full width instead of leaving 40% of the page blank.
          hasAside && 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'
        )}
      >
        <div>
          <Card header={model ? humanize(model.verbose_name) : 'Record'}>
            {subject === null ? (
              <p className="text-muted-foreground">
                {object.display} has no {model?.verbose_name ?? 'record'}.
              </p>
            ) : (
              <dl
                className={cn(
                  'divide-border divide-y',
                  // Two columns of pairs once there is genuinely room: these lists run to thirty
                  // rows, and a single column of them makes the page scroll for no reason. Not
                  // before lg -- a 10rem label beside a value in a 320px column is not a saving.
                  !hasAside && 'lg:grid lg:grid-cols-2 lg:gap-x-8 lg:divide-y-0'
                )}
              >
                {attributes.map(([key, value]) => (
                  <div
                    className={cn(
                      'grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-3 py-1.5',
                      !hasAside && 'lg:border-border lg:border-b'
                    )}
                    key={key}
                  >
                    <dt className="text-muted-foreground">{humanize(key)}</dt>
                    <dd className="min-w-0 break-words">
                      <Value value={value} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </Card>
          <Slot name="left_page" />
        </div>
        {/* Plugins drop cards into this column via PluginComponentExtension.right_page(). */}
        {hasAside ? (
          <div>
            <Slot name="right_page" />
          </div>
        ) : null}
      </div>

      <Slot name="full_width_page" />
    </>
  );
}
