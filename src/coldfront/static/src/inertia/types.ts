// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/** Shapes emitted by coldfront.inertia on the server. Keep in sync with props.py. */

export interface AuthProps {
  user: {
    id: number;
    username: string;
    display: string;
    is_staff: boolean;
    is_superuser: boolean;
  } | null;
}

export interface NavItemButton {
  url: string;
  title: string;
  icon: string;
  color: string;
}

export interface NavItem {
  label: string;
  url: string;
  active: boolean;
  buttons: NavItemButton[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export interface NavMenu {
  label: string;
  icon: string;
  groups: NavGroup[];
}

export interface SiteProps {
  version: string;
  static_url: string;
}

export interface PluginBundle {
  name: string;
  url: string;
}

/** A stylesheet contributed by a plugin, linked from the layout's <head>. */
export interface PluginStylesheet {
  name: string;
  url: string;
}

export interface FlashMessage {
  level: string;
  message: string;
}

export interface SharedProps {
  /** Inertia's PageProps constraint requires an index signature. */
  [key: string]: unknown;
  auth: AuthProps;
  nav: NavMenu[];
  site: SiteProps;
  plugins: { bundles: PluginBundle[]; stylesheets: PluginStylesheet[] };
}

/**
 * Flash lives on the *page*, not in props: inertia-django sets `_page["flash"]` alongside
 * `component`, `props` and `version`. Reading `usePage().props.flash` silently finds nothing.
 */
export interface PageWithFlash {
  flash?: { messages?: FlashMessage[] };
}

/**
 * The module shape a plugin bundle must default-export: component name -> lazy importer.
 * Names are matched against the component the server asked for.
 */
export type PluginPageMap = Record<string, () => Promise<{ default: unknown }>>;

/* --- Page props emitted by coldfront.inertia.context.serialize_context --- */

export interface ModelProps {
  app_label: string;
  model_name: string;
  label: string;
  verbose_name: string;
  verbose_name_plural: string;
  list_url: string | null;
  add_url: string | null;
}

export interface ActionProps {
  name: string;
  label: string;
  url: string;
  multi: boolean;
  return_url: string | null;
}

/** A table cell. `type` selects which renderer <Cell> uses; unknown types fall back to HTML. */
export interface CellProps {
  type: string;
  value?: unknown;
  display?: string;
  url?: string | null;
  color?: string | null;
  html?: string;
}

export interface ColumnProps {
  name: string;
  label: string;
  orderable: boolean;
  is_ordered: boolean;
  direction: 'asc' | 'desc' | null;
  /** Value to send as the ordering query parameter to sort by this column next. */
  order_by: string;
  order_by_field: string;
}

export interface RowActionProps {
  name: string;
  title: string;
  icon: string;
  color: string;
  url: string;
  return_url: string | null;
}

export interface RowProps {
  pk: number | string | null;
  url: string | null;
  cells: Record<string, CellProps>;
  actions: RowActionProps[];
  /** Context-specific buttons (workflow transitions) the server still renders as markup. */
  extra_buttons_html: string;
}

export interface PaginationProps {
  count: number;
  num_pages: number;
  page: number;
  per_page: number;
  has_previous: boolean;
  has_next: boolean;
  page_lengths: number[];
  /** Page numbers to offer, with null marking an elided run. */
  smart_pages: (number | null)[];
}

export interface TableProps {
  name: string;
  columns: ColumnProps[];
  /** Columns the user could add. `selected_columns` is what is currently shown. */
  available_columns: { name: string; label: string }[];
  selected_columns: { name: string; label: string }[];
  /** User-config API endpoint; column selection is a saved preference, not a query parameter. */
  config_url: string;
  /** Dotted path into the user config, e.g. "tables.AllocationTable". */
  config_root: string;
  rows: RowProps[];
  ordering: string[];
  empty_text: string;
  params: { order_by: string; page: string; per_page: string };
  pagination: PaginationProps | null;
}

export interface ChoiceProps {
  value: string | number | boolean | null;
  label: string;
}

export interface FieldProps {
  name: string;
  html_name: string;
  label: string;
  help_text: string;
  required: boolean;
  disabled: boolean;
  type: string;
  value: unknown;
  errors: string[];
  attrs: Record<string, string>;
  api_url: string | null;
  choices?: ChoiceProps[] | null;
  choices_truncated?: boolean;
}

export interface FieldsetProps {
  legend: string | null;
  fields: string[];
}

export interface FormProps {
  fieldsets: FieldsetProps[];
  fields: Record<string, FieldProps>;
  field_order: string[];
  unlisted_fields: string[];
  meta_fields: string[];
  nullable_fields: string[];
  errors: Record<string, string[]>;
  non_field_errors: string[];
  is_bound: boolean;
}

export interface TabProps {
  name: string;
  url: string;
  label: string;
  badge: string | number | null;
  weight: number;
  is_active: boolean;
  /** Whether the target is a React page, and so reachable by a client-side visit. */
  inertia: boolean;
}

export interface BreadcrumbProps {
  label: string;
  url: string | null;
}

/** An object serialized by the model's REST API serializer. */
export interface ObjectProps {
  id: number;
  display: string;
  display_url?: string | null;
  [key: string]: unknown;
}

/** A plugin component placed into a named page slot by PluginComponentExtension. */
export interface SlotComponent {
  component: string;
  props: Record<string, unknown>;
}

/** Slot name -> the components plugins contributed to it. */
export type SlotMap = Record<string, SlotComponent[]>;
