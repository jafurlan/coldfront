# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from typing import Any

from inertia.utils import InertiaJsonEncoder

__all__ = ("ColdFrontInertiaJsonEncoder",)


class ColdFrontInertiaJsonEncoder(InertiaJsonEncoder):
    """
    JSON encoder for Inertia page props.

    ``InertiaJsonEncoder`` extends Django's ``DjangoJSONEncoder``, so lazy translation proxies,
    ``Decimal``, ``UUID`` and date/time objects are already handled. This subclass adds the types
    ColdFront puts in view context that the base encoder does not know about.
    """

    def default(self, o: Any) -> Any:
        # django-money wraps amounts in a moneyed.Money instance, which is not a Decimal subclass.
        # Emit both parts so the frontend can format using the object's own currency.
        if o.__class__.__name__ == "Money" and hasattr(o, "amount") and hasattr(o, "currency"):
            return {"amount": str(o.amount), "currency": str(o.currency)}

        # Permission sets and similar are stored as sets, which JSON has no representation for.
        if isinstance(o, (set, frozenset)):
            return sorted(str(item) for item in o)

        return super().default(o)
