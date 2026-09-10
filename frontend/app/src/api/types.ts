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
  permission: string | null;
  legacy_url: string;
  hide_if_empty: boolean;
  /** Visibility or badge is computed per object, so this tab cannot be resolved from meta alone. */
  dynamic: boolean;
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
  table_name: string | null;
  features: string[];
  legacy_list_url: string | null;
  ported: boolean;
}

/** A detail-page tab, resolved by the server against one specific object. */
export interface ObjectTab {
  name: string;
  path: string;
  label: string;
  badge: string | null;
  weight: number;
  legacy_url: string | null;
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
  | {
      kind: 'model';
      app: string;
      model: string;
      action: string;
      legacy_url: string | null;
      ported: boolean;
    }
  | {
      kind: 'url';
      /** The Django view name behind the link, which is how a ported non-model page is matched. */
      view: string | null;
      url: string | null;
      ported: boolean;
    };

export interface NavigationButton {
  label: string;
  icon: string | null;
  color: string | null;
  target: NavigationTarget;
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
