# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""Multi-line text (textarea) form widgets."""

from django import forms


class Composer(forms.Textarea):
    """
    Textarea rendered as the kit composer — a focus-ring shell around an auto-growing,
    transparent textarea. A nicer single-control text input than a bare ``<textarea>``.
    """

    template_name = "crispy_cotton/widgets/composer.html"

    def __init__(self, attrs=None):
        # A short starting height; the composer auto-grows with content.
        default_attrs = {"rows": 2}
        if attrs:
            default_attrs.update(attrs)
        super().__init__(default_attrs)

    def get_context(self, name, value, attrs):
        context = super().get_context(name, value, attrs)
        # The composer shell styles itself; drop crispy's injected input class/style.
        context["widget"]["attrs"].pop("class", None)
        context["widget"]["attrs"].pop("style", None)
        return context


class MarkdownTextarea(forms.Textarea):
    """
    Provide a live preview for Markdown-formatted content.
    """

    template_name = "widgets/markdown_input.html"

    def __init__(self, attrs=None):
        # Markdown fields should use monospace font
        default_attrs = {
            "class": "font-monospace",
        }
        if attrs:
            default_attrs.update(attrs)

        super().__init__(default_attrs)
