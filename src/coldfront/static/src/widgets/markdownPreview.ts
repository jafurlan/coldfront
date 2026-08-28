// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Markdown widget "Preview" support (widgets/markdown_input.html).
//
// The Preview button POSTs to core:render_markdown via htmx, but the widget's
// textarea is named after its form field (e.g. "comments"), while the endpoint reads
// a `text` parameter — so without help the server renders an empty string. This
// rewrites the outgoing request to send the textarea's current value as `text` (and
// the CSRF header, since the parameters are replaced wholesale).
//
// A single document-level, delegated listener also covers markdown widgets that htmx
// swaps in later (e.g. inside modals).

interface HtmxConfigRequestDetail {
  parameters: Record<string, string>;
  headers: Record<string, string>;
}

export function initMarkdownPreviews(): void {
  document.addEventListener('htmx:configRequest', (event) => {
    const target = event.target;
    if (
      !(target instanceof HTMLElement) ||
      !target.classList.contains('preview-button')
    ) {
      return;
    }

    const textarea = target
      .closest('.markdown-widget')
      ?.querySelector('textarea');
    const detail = (event as CustomEvent<HtmxConfigRequestDetail>).detail;
    detail.parameters = {
      text: textarea instanceof HTMLTextAreaElement ? textarea.value : '',
    };
    detail.headers['X-CSRFToken'] = window.CSRF_TOKEN;
  });
}
