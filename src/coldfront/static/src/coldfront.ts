// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Application bundle: Tailwind v4 + Cotton UI kit + Alpine + htmx. This is the
// single frontend entry loaded by base/base.html. (The former Bootstrap bundle
// modules under src/ remain for reference while pages are migrated page-by-page.)

import './tailwind.css';
// Font Awesome — menu/chrome icons are `fa-*` classes (incl. the backend-defined
// menu.icon_class / button.icon_class values).
import '@fortawesome/fontawesome-free/css/all.min.css';
import 'htmx.org';
import Alpine from 'alpinejs';
import collapse from '@alpinejs/collapse';
import focus from '@alpinejs/focus';
// The Cotton UI kit runtime registers its Alpine components on `alpine:init`
// using the global `Alpine`; its listener runs at Alpine.start(), so exposing
// the global before start() (below) is sufficient.
import './vendor/cotton-ui.esm.js';
// Native (Alpine) driver for the API-backed `.api-select` widgets, replacing the
// legacy TomSelect bundle. Rendered by cotton/cf/apiselect.html.
import { registerApiSelect } from './select/apiSelect';
// Value/label-aware multi-select (submits PKs) for ComboBox / TagComboBox,
// rendered by crispy_cotton/widgets/combobox.html.
import { registerComboBox } from './select/comboBox';
// Row selection (select-all + shift-range) for bulk-action tables.
import { initRowSelect } from './table/rowSelect';
// Table-configuration modal: add/remove/reorder columns + save to the user API.
import { initTableConfig } from './table/tableConfig';
// Markdown widget Preview button: send the textarea content to core:render_markdown.
import { initMarkdownPreviews } from './widgets/markdownPreview';
// Disable-other-fields-when-a-switch-is-on behavior (e.g. notify_all disables
// users/groups). Declared per form via x-data="fieldToggle({...})".
import { registerFieldToggle } from './widgets/fieldToggle';

window.Alpine = Alpine;
Alpine.plugin(collapse);
Alpine.plugin(focus);
registerApiSelect(Alpine);
registerComboBox(Alpine);
registerFieldToggle(Alpine);

// The Cotton UI kit's `switchInput` binds its hidden checkbox with
// `x-model.boolean`. On a checkbox the `.boolean` modifier casts the element's
// `value` ("on") to a Boolean — always true — so the checkbox is pinned `checked`
// regardless of the visible toggle, and any BooleanField rendered as a switch
// always submits its "on" value. The binding can't be fixed in place: the kit
// applies it through an `x-bind` object, and Alpine does not reactively update an
// input's `checked` property via object bindings (only via a direct attribute).
// So drop the model binding and sync the checkbox imperatively from `switchOn`,
// dispatching a native `change` event on each toggle so the switch behaves like a
// real checkbox (letting listeners such as fieldToggle react to it).
// Patched here rather than in the vendored bundle so it survives re-vendoring.
const originalAlpineData = Alpine.data.bind(Alpine);
Alpine.data = ((
  name: string,
  factory: (...args: unknown[]) => Record<string, unknown>
) => {
  if (name !== 'switchInput') return originalAlpineData(name, factory);
  return originalAlpineData(name, (...args: unknown[]) => {
    const component = factory(...args);
    const input = { ...(component.input as Record<string, unknown>) };
    delete input['x-model.boolean'];
    component.input = input;
    const originalInit = component.init as (() => void) | undefined;
    component.init = function (this: {
      switchOn: boolean;
      $el: HTMLElement;
      $watch: (prop: string, cb: (value: boolean) => void) => void;
    }) {
      originalInit?.call(this);
      // The kit's `x-ref="input"` is set through the same x-bind object and does
      // not register (empty `$refs`), so reach the checkbox via the root element.
      const checkbox = this.$el.querySelector<HTMLInputElement>(
        'input[type="checkbox"]'
      );
      const sync = (value: boolean) => {
        if (!checkbox || checkbox.checked === value) return;
        checkbox.checked = value;
        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
      };
      sync(this.switchOn);
      this.$watch('switchOn', sync);
    };
    return component;
  });
}) as typeof Alpine.data;

/** Apply the persisted theme as a `.dark` class — the kit keys dark mode off `.dark`. */
function applyTheme(): void {
  const stored = localStorage.getItem('theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = stored ? stored === 'dark' : prefersDark;
  document.documentElement.classList.toggle('dark', dark);
}

function initThemeToggle(): void {
  const toggle = document.getElementById('theme-toggle');
  toggle?.addEventListener('click', () => {
    const dark = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  });
}

applyTheme();
document.addEventListener('DOMContentLoaded', initThemeToggle);
initRowSelect();
initTableConfig();
initMarkdownPreviews();
Alpine.start();
