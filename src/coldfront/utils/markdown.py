# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Rendering Markdown, which a few models do to their own content.

It was a template filter, which made it unavailable to anything that is not a template. The models
that need it -- a custom field's description, a comment -- need it whether or not a page is being
rendered, so it lives here now and the API can use it too.
"""

from django.conf import settings
from django.utils.safestring import mark_safe
from markdown import markdown
from markdown.extensions.tables import TableExtension

from coldfront.utils.html import clean_html

__all__ = ("render_markdown",)


def render_markdown(value):
    if not value:
        return ""

    html = markdown(
        value,
        extensions=["def_list", "fenced_code", TableExtension(use_align_attribute=True)],
    )
    if html:
        html = f'<div class="rendered-markdown">{html}</div>'

    return mark_safe(clean_html(html, settings.ALLOWED_URL_SCHEMES))
