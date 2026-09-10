// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

import { Link } from '@inertiajs/react';
import { Check, X } from 'lucide-react';
import { Badge } from '../ui/Card';
import type { CellProps } from '../types';

/**
 * Render one table cell from its serialized form.
 *
 * The server tags each cell with a type derived from its django-tables2 column class. Cells the
 * server could not type arrive as `{type: "html"}` and are rendered as-is; that fallback is what
 * lets every existing column keep working while typed serializers land one at a time. It is also
 * the part of this design to remove before production -- HTML in props cannot be sorted, themed
 * or consumed by anything but a browser. Now that Inertia pages no longer load Bootstrap, that
 * markup renders unstyled, which is the point: the debt is visible rather than merely documented.
 *
 * One rule governs colour in here: **colour is always a mark, never a fill**. A status is a
 * coloured disc followed by its name in ordinary ink. Filled pills were tried and lost -- a
 * screen of twenty-five saturated lozenges is the loudest thing on a list page while carrying
 * no more information than the word does, and it makes a hex-coloured label from
 * ColoredLabelColumn either illegible or dependent on guessing a readable text colour. A disc
 * stays legible against any ground, in either theme, at any saturation the server hands us.
 */

/** Bootstrap colour names from ChoiceSet.colors, resolved to the design tokens. */
const STATUS_COLOR: Record<string, string> = {
  primary: 'var(--primary)',
  secondary: 'var(--muted-foreground)',
  success: 'var(--success)',
  danger: 'var(--destructive)',
  warning: 'var(--warning)',
  info: 'var(--info)',
  light: 'var(--muted-foreground)',
  dark: 'var(--foreground)',
};

/** True when the colour is RRGGBB row data rather than one of the names above. */
function isHex(color: string | null | undefined): boolean {
  return /^[0-9a-f]{6}$/i.test(color ?? '');
}

/**
 * The CSS colour for a server-supplied colour name, or null when it is not a workflow state.
 *
 * DataTable uses this for the state rail down the left edge of each row, which is why hex
 * colours return null: those come from ColoredLabelColumn and identify a *kind* of thing, so
 * railing a row in one would be colour without meaning.
 */
export function statusColor(color: string | null | undefined): string | null {
  if (color == null || isHex(color)) return null;
  return STATUS_COLOR[color] ?? null;
}

function Dot({ color }: { color: string }) {
  return (
    <span
      // Per-row colour cannot be a Tailwind class: the JIT only emits utilities it can see as
      // literal strings at build time, so `bg-[#${...}]` never exists. Inline style is correct.
      style={{ backgroundColor: color }}
      className="size-1.5 shrink-0 rounded-full"
      aria-hidden="true"
    />
  );
}

function Status({ label, color }: { label: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Dot color={color} />
      {label}
    </span>
  );
}

export function Cell({ cell }: { cell: CellProps }) {
  const empty = <span className="text-muted-foreground/60">&mdash;</span>;

  switch (cell.type) {
    case 'link':
      return cell.value == null ? (
        empty
      ) : (
        // Ink, not blue. In most of these tables the first column is a link on every single row,
        // and colouring all of them turns the identifying column into a wall of blue. The rule
        // stays visible so the affordance does not depend on hovering.
        <Link
          href={cell.url ?? '#'}
          className="decoration-border hover:decoration-primary hover:text-primary underline decoration-1 underline-offset-4 transition-colors"
        >
          {String(cell.value)}
        </Link>
      );

    case 'text':
      return cell.value == null || cell.value === '' ? (
        empty
      ) : (
        <>{String(cell.value)}</>
      );

    case 'count':
      return cell.value == null || cell.value === '' ? (
        empty
      ) : (
        <span className="tabular-nums">{String(cell.value)}</span>
      );

    case 'date':
    case 'datetime':
      return cell.value == null ? (
        empty
      ) : (
        <time
          dateTime={String(cell.value)}
          className="tabular-nums whitespace-nowrap"
        >
          {cell.display ?? String(cell.value)}
        </time>
      );

    case 'boolean':
      if (cell.value == null) return empty;
      // False is not an error. A red cross down a column of "is locked" reads as twenty alarms
      // where there are none, so only the affirmative carries colour.
      return cell.value ? (
        <Check className="text-success size-4" aria-label="Yes" />
      ) : (
        <X className="text-muted-foreground/60 size-4" aria-label="No" />
      );

    case 'badge': {
      if (cell.value == null) return empty;
      const label = String(cell.value);
      // ChoiceFieldColumn gives a Bootstrap colour name; ColoredLabelColumn gives RRGGBB.
      const color = isHex(cell.color)
        ? `#${cell.color}`
        : (STATUS_COLOR[cell.color ?? 'secondary'] ?? STATUS_COLOR.secondary);
      const status = <Status label={label} color={color} />;
      return cell.url ? (
        <Link
          href={cell.url}
          className="hover:text-primary transition-colors"
          title={label}
        >
          {status}
        </Link>
      ) : (
        status
      );
    }

    case 'color':
      return (
        <span
          className="inline-block h-4 w-8 rounded-sm border align-middle"
          style={{ backgroundColor: `#${String(cell.value)}` }}
        />
      );

    case 'tags': {
      const tags = (cell.value ?? []) as {
        name: string;
        slug: string;
        color: string;
      }[];
      if (!tags.length) return empty;
      return (
        <span className="flex flex-wrap gap-1">
          {tags.map((tag) => (
            // A tag's colour is identity rather than state, so it keeps its chip -- but the
            // colour is still carried by the disc, which is why an almost-white tag is readable.
            <Badge
              key={tag.slug}
              value={
                <span className="inline-flex items-center gap-1">
                  <Dot color={`#${tag.color}`} />
                  {tag.name}
                </span>
              }
            />
          ))}
        </span>
      );
    }

    case 'bytes':
      return cell.value == null ? (
        <>{empty}</>
      ) : (
        <span className="tabular-nums whitespace-nowrap">{cell.display}</span>
      );

    case 'html':
      return <span dangerouslySetInnerHTML={{ __html: cell.html ?? '' }} />;

    default:
      return cell.value == null ? empty : <>{String(cell.value)}</>;
  }
}
