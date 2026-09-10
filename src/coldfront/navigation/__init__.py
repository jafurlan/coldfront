# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The navigation menu, as intent rather than as links.

An item names a model and an action. It does not name a URL, and it does not reverse one at import
time -- the client owns its own route table, and a menu carrying server-built paths would be
describing a URL space the client does not use.
"""

from dataclasses import dataclass, field
from typing import Optional, Sequence

__all__ = ("Menu", "MenuGroup", "MenuItem", "get_model_item")


@dataclass
class MenuItem:
    """One destination. `model` is `app_label.model_name`; `page` names a non-model screen."""

    label: str
    model: Optional[str] = None
    page: Optional[str] = None
    permissions: Sequence[str] = ()
    staff_only: bool = False
    #: Secondary actions offered beside the item, e.g. "add".
    actions: Sequence[str] = field(default_factory=tuple)


@dataclass
class MenuGroup:
    label: str
    items: Sequence[MenuItem]


@dataclass
class Menu:
    label: str
    icon_class: str
    groups: Sequence[MenuGroup]

    @property
    def name(self):
        return self.label.replace(" ", "_")


def get_model_item(app_label, model_name, label, actions=("add",), staff_only=False):
    return MenuItem(
        label=label,
        model=f"{app_label}.{model_name}",
        permissions=[f"{app_label}.view_{model_name}"],
        staff_only=staff_only,
        actions=tuple(actions),
    )
