# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django import template
from django.utils.html import escape
from django.utils.safestring import mark_safe

from coldfront.core.choices import button_class
from coldfront.core.models import CustomLink

register = template.Library()

LINK_BUTTON = '<a href="{}"{} class="btn btn-sm btn-{}">{}</a>\n'

# Alpine dropdown (the kit chrome has no Bootstrap JS, so `data-bs-toggle` is inert).
GROUP_BUTTON = """
<div class="relative inline-flex" x-data="{{ open: false }}" @click.outside="open = false">
    <button
        class="btn btn-sm btn-{} inline-flex items-center gap-1"
        type="button"
        @click="open = !open">
        {} <i class="fa-solid fa-chevron-down text-[10px]"></i>
    </button>
    <div
        x-show="open"
        x-cloak
        x-transition
        class="absolute right-0 top-full z-20 mt-1 min-w-40 overflow-hidden rounded-control border border-[color:var(--color-box-border)] bg-[var(--color-surface)] py-1 text-left shadow-lg">
        {}
    </div>
</div>
"""

GROUP_LINK = (
    '<a class="block px-4 py-1.5 text-sm text-ink-700 hover:bg-ink-100 '
    'dark:text-ink-200 dark:hover:bg-ink-800" href="{}"{}>{}</a>\n'
)


@register.simple_tag(takes_context=True)
def custom_links(context, obj):
    """
    Render all applicable custom links for the given object.
    """

    from coldfront.core.models import ObjectType

    object_type = ObjectType.objects.get_for_model(obj)
    custom_links = CustomLink.objects.filter(object_types=object_type, enabled=True)
    if not custom_links:
        return ""

    # Pass select context data when rendering the CustomLink
    link_context = {
        "object": obj,
        "debug": context.get("debug", False),
        "request": context["request"],
        "user": context["user"],
        "perms": context["perms"],
    }
    template_code = ""
    group_names = {}

    for cl in custom_links:
        # Organize custom links by group
        if cl.group_name and cl.group_name in group_names:
            group_names[cl.group_name].append(cl)
        elif cl.group_name:
            group_names[cl.group_name] = [cl]

        # Add non-grouped links
        else:
            btn_class = button_class(cl.button_class)
            try:
                if rendered := cl.render(link_context):
                    template_code += LINK_BUTTON.format(
                        rendered["link"], rendered["link_target"], btn_class, rendered["text"]
                    )
            except Exception as e:
                template_code += (
                    f'<a class="btn btn-sm btn-outline-secondary" disabled="disabled" title="{e}">'
                    f'<i class="fa-solid fa-triangle-exclamation"></i> {cl.name}</a>\n'
                )

    # Add grouped links to template
    for group, links in group_names.items():
        links_rendered = []

        for cl in links:
            try:
                if rendered := cl.render(link_context):
                    links_rendered.append(
                        GROUP_LINK.format(rendered["link"], rendered["link_target"], rendered["text"])
                    )
            except Exception as e:
                links_rendered.append(
                    f'<span class="block px-4 py-1.5 text-sm text-ink-400 dark:text-ink-500" title="{e}">'
                    f'<i class="fa-solid fa-triangle-exclamation"></i> {cl.name}</span>'
                )

        if links_rendered:
            template_code += GROUP_BUTTON.format(
                button_class(links[0].button_class), escape(group), "".join(links_rendered)
            )

    return mark_safe(template_code)
