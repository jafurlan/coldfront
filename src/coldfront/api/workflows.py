# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The shape of every workflow, as data.

A client rendering a status badge needs the label and colour for a state, and a client rendering a
workflow diagram needs the transitions between them. Neither varies by object or by user, so both
belong in one static document rather than being recomputed per row -- which is the whole point:
``?include=transitions`` costs plugin permission callbacks per object, and a status badge should
cost nothing.
"""

from coldfront.flows import ColdFrontFlow

__all__ = ("get_workflows",)


def _flow_classes():
    """
    Every registered workflow.

    ``ColdFrontFlow.__subclasses__()`` is complete here because ``config/urls.py`` calls
    ``include()`` for every app at import time, which imports each app's views, which import its
    flows. By the time any view runs, they are all loaded.
    """
    seen = {}
    pending = list(ColdFrontFlow.__subclasses__())
    while pending:
        flow = pending.pop()
        pending.extend(flow.__subclasses__())
        # A base class shared by several concrete flows describes no workflow of its own.
        if flow.state_choices is None or flow.__subclasses__():
            continue
        seen[f"{flow.__module__}.{flow.__qualname__}"] = flow
    return [seen[key] for key in sorted(seen)]


def get_workflows():
    return {
        "workflows": [
            {
                "name": flow.__name__,
                "label": str(flow.label),
                "state_field": flow.state_attr,
                "states": flow.get_states(),
                "transitions": flow.get_transition_graph(),
            }
            for flow in _flow_classes()
        ]
    }
