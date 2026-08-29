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
// Value/label-aware multi-select (submits PKs) for KitComboBox / TagSelectMultiple,
// rendered by crispy_cotton/widgets/combobox.html.
import { registerComboBox } from './select/comboBox';
// Row selection (select-all + shift-range) for bulk-action tables.
import { initRowSelect } from './table/rowSelect';
// Table-configuration modal: add/remove/reorder columns + save to the user API.
import { initTableConfig } from './table/tableConfig';
// Markdown widget Preview button: send the textarea content to core:render_markdown.
import { initMarkdownPreviews } from './widgets/markdownPreview';

window.Alpine = Alpine;
Alpine.plugin(collapse);
Alpine.plugin(focus);
registerApiSelect(Alpine);
registerComboBox(Alpine);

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
