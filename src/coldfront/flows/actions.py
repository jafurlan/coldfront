# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
What a workflow transition is called, and who may perform it.

These were `ObjectAction`s in the view layer: half API metadata, half button. The button half --
the template that rendered it, the URL kwargs it needed, its icon -- went with the pages. What is
left is the part the API always needed: the name a transition is routed under, the label a client
shows, and the permission it is gated on.
"""

__all__ = ("FlowAction",)


class FlowAction:
    """
    Params:
        name: The action name, which is also the API route the transition is performed through.
        transition: The flow transition this action performs.
        label: Human-friendly label.
        permissions_required: The model permissions a user must hold to perform it.
    """

    name = ""
    transition = None
    label = None
    multi = False
    permissions_required = set()
