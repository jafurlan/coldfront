# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Markdown rendering.

This was a Django template filter (``{{ value|markdown }}``) in
``coldfront.core.templatetags.builtins``. Nothing renders a Django template on this branch, but
``CustomField.description`` is still rendered to HTML on the server before it reaches the form
serializer, so the function itself stays -- as a plain function, in the place a plain function
belongs.
"""

from django.conf import settings
from django.utils.safestring import mark_safe
from markdown import markdown
from markdown.extensions.tables import TableExtension

from coldfront.utils.html import clean_html

__all__ = ("render_markdown",)


def render_markdown(value):
    """
    Render a string as Markdown, sanitized against the configured URL schemes.
    """
    if not value:
        return ""

    html = markdown(
        value,
        extensions=[
            "def_list",
            "fenced_code",
            TableExtension(use_align_attribute=True),
        ],
    )

    # If the string is not empty wrap it in rendered-markdown to style tables
    if html:
        html = f'<div class="rendered-markdown">{html}</div>'

    return mark_safe(clean_html(html, settings.ALLOWED_URL_SCHEMES))
