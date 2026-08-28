// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Native (Alpine) replacement for the TomSelect-backed `.api-select` widget.
//
// The dynamic select fields (`DynamicModelChoiceField` / ...MultipleChoiceField,
// rendered by `APISelectWidget`) have no server-rendered options — their choices
// are fetched on demand from ColdFront's REST API. The legacy Bootstrap bundle
// initialized these with TomSelect; the Tailwind bundle drives them with this
// Alpine component instead, rendered by `cotton/cf/apiselect.html`.
//
// It reproduces the parts of the old `ColdFrontTomSelect` contract that the app
// relies on: static query params, dependent ("dynamic") params sourced from other
// form fields, a null option, on-focus preloading, backend search, and the
// `?brief=true&limit=N&q=…` request shape returning `{ results: [...] }`.

// Alpine ships without bundled types; we only need `data()` here.
type AlpineLike = { data: (name: string, callback: unknown) => void };

type Option = {
  value: string;
  label: string;
  description?: string | null;
  depth?: number | null;
  parent?: string | null;
};

type StaticParam = { queryParam: string; queryValue: unknown[] };
type DynamicParam = { fieldName: string; queryParam: string };

export type ApiSelectConfig = {
  url: string;
  name: string;
  multiple: boolean;
  placeholder: string;
  nullOption: string | null;
  staticParams: StaticParam[];
  dynamicParams: DynamicParam[];
  initial: Option[];
  limit: number;
};

const LABEL_FIELD = 'display';
const VALUE_FIELD = 'id';

export function registerApiSelect(Alpine: AlpineLike): void {
  Alpine.data('apiSelect', (config: ApiSelectConfig) => ({
    open: false,
    search: '',
    loading: false,
    loaded: false,
    options: [] as Option[],
    selected: [] as Option[],
    activeIndex: -1,
    _debounce: 0 as ReturnType<typeof setTimeout> | number,

    init() {
      this.selected = Array.isArray(config.initial) ? [...config.initial] : [];

      // When a field we depend on changes, our available options change too:
      // clear the current selection and force a fresh load on next open.
      for (const dep of config.dynamicParams) {
        const el = document.querySelector(`[name="${dep.fieldName}"]`);
        el?.addEventListener('change', () => {
          this.selected = [];
          this.loaded = false;
          this.options = [];
          if (this.open) this.load();
        });
      }
    },

    // --- request building -------------------------------------------------

    buildUrl(): string {
      let url = config.url;
      const params = new URLSearchParams();

      // Static params declared on the field (e.g. usable=true, object_type_id=3).
      for (const { queryParam, queryValue } of config.staticParams) {
        for (const v of queryValue) params.append(queryParam, String(v));
      }

      // Dependent params sourced from another field's current value(s). Also
      // supports `{{token}}` path substitution in the URL for the same source.
      for (const { fieldName, queryParam } of config.dynamicParams) {
        const values = this.fieldValues(fieldName);
        const token = `{{${fieldName}}}`;
        if (url.includes(token)) {
          if (values.length === 0) return ''; // required path value missing
          url = url.split(token).join(values[0]);
        } else {
          for (const v of values) params.append(queryParam, v);
        }
      }

      if (this.search) params.append('q', this.search);
      params.append('brief', 'true');
      params.append('limit', String(config.limit));

      const qs = params.toString();
      return qs ? `${url}${url.includes('?') ? '&' : '?'}${qs}` : url;
    },

    fieldValues(fieldName: string): string[] {
      const el = document.querySelector<HTMLSelectElement | HTMLInputElement>(
        `[name="${fieldName}"]`
      );
      if (!el) return [];
      if (el instanceof HTMLSelectElement && el.multiple) {
        return Array.from(el.selectedOptions).map((o) => o.value);
      }
      return el.value ? [el.value] : [];
    },

    // --- data loading -----------------------------------------------------

    async load() {
      const url = this.buildUrl();
      if (!url) {
        this.options = this.nullOptions();
        this.loaded = true;
        return;
      }
      this.loading = true;
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
        });
        const data = await res.json();
        const results: Record<string, unknown>[] = data.results || [];
        this.options = [
          ...this.nullOptions(),
          ...results.map((r) => this.toOption(r)),
        ];
      } catch {
        this.options = this.nullOptions();
      } finally {
        this.loading = false;
        this.loaded = true;
        this.activeIndex = this.options.length ? 0 : -1;
      }
    },

    nullOptions(): Option[] {
      // The null option represents an explicit "none" choice; only offer it when
      // the user is not searching (matching the legacy widget's behavior).
      if (config.nullOption && !this.search) {
        return [{ value: 'null', label: config.nullOption }];
      }
      return [];
    },

    toOption(r: Record<string, unknown>): Option {
      const parent = r['parent'] as Record<string, unknown> | undefined;
      return {
        value: String(r[VALUE_FIELD]),
        label: String(r[LABEL_FIELD]),
        description: (r['description'] as string) || null,
        depth: (r['_depth'] as number) || null,
        parent: parent ? String(parent[LABEL_FIELD]) : null,
      };
    },

    // --- interaction ------------------------------------------------------

    onOpen() {
      this.open = true;
      if (!this.loaded) this.load();
      const self = this as unknown as {
        $nextTick: (cb: () => void) => void;
        $refs: Record<string, HTMLElement | undefined>;
      };
      self.$nextTick(() => self.$refs.searchInput?.focus());
    },

    toggleOpen() {
      if (this.open) {
        this.open = false;
      } else {
        this.onOpen();
      }
    },

    onSearch() {
      clearTimeout(this._debounce as number);
      this._debounce = setTimeout(() => this.load(), 250);
    },

    isSelected(value: string): boolean {
      return this.selected.some((o) => o.value === value);
    },

    choose(opt: Option) {
      if (config.multiple) {
        if (this.isSelected(opt.value)) {
          this.remove(opt.value);
        } else {
          this.selected.push(opt);
        }
      } else {
        this.selected = [opt];
        this.open = false;
      }
    },

    remove(value: string) {
      this.selected = this.selected.filter((o) => o.value !== value);
    },

    move(delta: number) {
      if (!this.options.length) return;
      this.activeIndex =
        (this.activeIndex + delta + this.options.length) % this.options.length;
    },

    chooseActive() {
      const opt = this.options[this.activeIndex];
      if (opt) this.choose(opt);
    },

    get displayLabel(): string {
      return this.selected.length ? this.selected[0].label : '';
    },

    // Config values surfaced for the template.
    multiple: config.multiple,
    name: config.name,
    placeholder: config.placeholder,
  }));
}
