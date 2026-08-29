// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Value/label-aware, searchable multi-select rendered with the Cotton UI kit
// combobox's look.
//
// The kit's own `combobox` component is string-only — the visible tag *is* the
// submitted value — so it can only back free-text / string-choice fields. This
// component adds a value≠label data model, which lets it back primary-key
// selections (e.g. `ModelMultipleChoiceField` / Tags): it displays option labels
// but submits option values through a hidden `<select multiple>`.
//
// Config is read from the DOM in `init()` (no JSON-in-attribute escaping): scalar
// options come from `data-*` attributes on the root; the choice list arrives as
// hidden `[data-cb-option]` carrier elements (data-value / data-label /
// data-selected). Rendered by `crispy_cotton/widgets/combobox.html`
// (`KitComboBox` / `TagSelectMultiple`).

// Alpine ships without bundled types; we only need `data()` here.
type AlpineLike = { data: (name: string, callback: unknown) => void };

type Option = { value: string; label: string };

// Alpine magics used by the component, cast locally where needed (matching
// select/apiSelect.ts) since Alpine's `this` isn't typed.
type AlpineMagics = {
  $el: HTMLElement;
  $refs: Record<string, HTMLElement | undefined>;
  $nextTick: (cb: () => void) => void;
};

export function registerComboBox(Alpine: AlpineLike): void {
  Alpine.data('cfComboBox', () => ({
    isOpen: false,
    highlightedIndex: 0,
    searchTerm: '',
    options: [] as Option[],
    selected: [] as string[],
    name: '',
    placeholder: '',
    searchable: true,
    writable: false,
    maxTags: -1,
    disabled: false,

    init() {
      const el = (this as unknown as AlpineMagics).$el;
      this.name = el.dataset.name ?? '';
      this.placeholder = el.dataset.placeholder ?? '';
      this.searchable = el.dataset.searchable !== 'false';
      this.writable = el.dataset.writable === 'true';
      this.maxTags = Number(el.dataset.maxTags ?? '-1');
      this.disabled = el.dataset.disabled === 'true';

      const carriers = Array.from(
        el.querySelectorAll<HTMLElement>('[data-cb-option]')
      );
      this.options = carriers.map((c) => ({
        value: c.dataset.value ?? '',
        label: c.dataset.label ?? '',
      }));
      this.selected = carriers
        .filter((c) => c.dataset.selected === 'true')
        .map((c) => c.dataset.value ?? '');
    },

    get filteredOptions(): Option[] {
      if (!this.searchTerm) return this.options;
      const q = this.searchTerm.toLowerCase();
      return this.options.filter((o) => o.label.toLowerCase().includes(q));
    },

    get selectedOptions(): Option[] {
      return this.selected
        .map((v) => this.options.find((o) => o.value === v))
        .filter((o): o is Option => Boolean(o));
    },

    get hasTagsRemaining(): boolean {
      return this.maxTags > 0 ? this.selected.length < this.maxTags : true;
    },

    get getPlaceholder(): string {
      if (this.isOpen && !this.hasTagsRemaining) return 'Maximum reached';
      if (this.selected.length === 0)
        return this.placeholder || 'Select options...';
      return '';
    },

    isSelected(value: string): boolean {
      return this.selected.includes(value);
    },

    focusSearch() {
      if (!this.searchable) return;
      const self = this as unknown as AlpineMagics;
      self.$nextTick(() => self.$refs.searchInput?.focus());
    },

    openDropdown() {
      if (this.disabled) return;
      this.isOpen = true;
      this.highlightedIndex = 0;
      this.focusSearch();
    },

    closeDropdown() {
      this.isOpen = false;
      this.searchTerm = '';
    },

    toggleOption(option: Option) {
      if (this.disabled) return;
      if (this.isSelected(option.value)) {
        this.selected = this.selected.filter((v) => v !== option.value);
        return;
      }
      if (!this.hasTagsRemaining) return;
      // maxTags === 1 behaves like a single-select: replace the current choice.
      if (this.maxTags === 1) this.selected = [];
      this.selected.push(option.value);
      this.searchTerm = '';
      this.focusSearch();
    },

    removeTag(value: string) {
      if (this.disabled) return;
      this.selected = this.selected.filter((v) => v !== value);
    },

    removeLastTag() {
      if (this.selected.length > 0 && !this.searchTerm) {
        this.selected = this.selected.slice(0, -1);
      }
    },

    handleEnter() {
      const opt = this.filteredOptions[this.highlightedIndex];
      if (opt) this.toggleOption(opt);
    },

    highlightNext() {
      if (this.highlightedIndex < this.filteredOptions.length - 1)
        this.highlightedIndex++;
    },

    highlightPrev() {
      if (this.highlightedIndex > 0) this.highlightedIndex--;
    },
  }));
}
