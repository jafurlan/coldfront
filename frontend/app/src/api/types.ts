// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

/**
 * Hand-written types for endpoints the generator describes only as a bare object.
 *
 * `/meta/` and `/navigation/` return shapes assembled in Python from the registries rather than
 * from a serializer, so drf-spectacular has nothing to introspect and types them as
 * `Record<string, unknown>`. Giving them real types here is the alternative to inventing
 * serializers whose only purpose is to describe a response.
 */

export interface ModelPermissions {
  [action: string]: boolean;
}

export interface ModelActionMeta {
  name: string;
  label: string;
  multi: boolean;
  permitted: boolean;
}

export interface ModelViewMeta {
  name: string;
  path: string;
  label: string;
  weight: number;
}

export interface ModelColumnMeta {
  id: string;
  label: string;
  default: boolean;
  /** The `?ordering=` term, or null when the API cannot sort by this column. */
  ordering: string | null;
}

export interface ModelMeta {
  model: string;
  app_label: string;
  model_name: string;
  verbose_name: string;
  verbose_name_plural: string;
  permissions: ModelPermissions;
  actions: ModelActionMeta[];
  views: ModelViewMeta[];
  columns: ModelColumnMeta[];
  features: string[];
}

export interface WorkflowState {
  value: string;
  label: string;
  color: string | null;
}

export interface WorkflowTransition {
  name: string;
  label: string;
  source: string | null;
  target: string | null;
  permissions_required: string[];
}

export interface Workflow {
  name: string;
  label: string;
  state_field: string;
  states: WorkflowState[];
  transitions: WorkflowTransition[];
}

export interface Workflows {
  workflows: Workflow[];
}

export type NavigationTarget =
  | { kind: 'model'; app: string; model: string; action: string }
  | { kind: 'page'; page: string | null };

export interface NavigationButton {
  label: string;
  /** The action the button performs on the item's model, e.g. `add`. */
  action: string;
}

export interface NavigationItem {
  label: string;
  target: NavigationTarget;
  buttons: NavigationButton[];
}

export interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

export interface NavigationMenu {
  label: string;
  name: string;
  icon: string | null;
  groups: NavigationGroup[];
}

export interface Navigation {
  menus: NavigationMenu[];
}

/**
 * One control on a form, as `form-schema` describes it.
 *
 * The server introspects the real Django form, so this mirrors what that form would render --
 * including the fields a client would not think to ask for, like the `_init_time` the concurrency
 * check reads back. A client posts every name it was given.
 */
export interface FormFieldDescriptor {
  name: string;
  label: string;
  help_text: string;
  required: boolean;
  /** A value the form will not accept a change to; `help_text` says why. */
  disabled: boolean;
  hidden: boolean;
  initial: unknown;
  type: 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object';
  /** Which control to render. Unrecognised values fall back to a text box, never to nothing. */
  widget: string;
  /** Changing this field changes which fields exist, so the schema must be fetched again. */
  reloads: boolean;
  constraints: {
    min_length?: number;
    max_length?: number;
    minimum?: number;
    maximum?: number;
    multiple_of?: number;
  };
  choices?: { value: unknown; label: string; group?: string }[];
  reference?: {
    model: string;
    multiple: boolean;
    params: Record<string, unknown>;
    api: string | null;
  };
  /** What a dynamically added field writes: an attribute, an extension, or a related object. */
  source?: {
    kind: 'attribute' | 'extension' | 'related';
    name?: string;
    model?: string;
    field?: string;
    fk?: string;
    target_model?: string;
  };
  /** The original JSON Schema, for a field built from a resource's attribute schema. */
  schema?: Record<string, unknown>;
}

export interface FormSchema {
  model: string;
  view: string;
  object_id: number | null;
  fields: FormFieldDescriptor[];
}

/** A filter the list endpoint accepts, as `/filters/` describes it. */
export interface FilterDescriptor {
  name: string;
  label: string;
  type: string;
  field: string;
  lookup: string;
  exclude: boolean;
  multiple: boolean;
  /** Repeating the parameter narrows rather than widens: `?tag=a&tag=b` means "has both". */
  conjoined: boolean;
  custom_field: boolean;
  choices?: { value: unknown; label: string }[];
  reference?: { model: string; value_field: string; api: string | null };
}

export interface FilterDescriptors {
  model: string;
  filters: FilterDescriptor[];
  /** Open-ended JSON lookups, which are a shape rather than a list. */
  attribute_filters: { prefix: string; field: string; description: string } | null;
}
