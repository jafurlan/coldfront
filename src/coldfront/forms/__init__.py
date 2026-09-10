# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
The model forms the SPA renders through `form-schema`.

What is left after the pages went: the base `ModelForm`s and the one non-model form a model form
composes (`TenancyForm`). The bulk-edit, bulk-import and filter forms are gone with the screens
that submitted them -- the API has bulk PATCH and DELETE of its own, and filtering is query
parameters described by `/filters/`.
"""

from .forms import TenancyForm
from .model_forms import (
    ColdFrontModelForm,
    NestedGroupModelForm,
    OrganizationalModelForm,
    PrimaryModelForm,
)

__all__ = (
    "ColdFrontModelForm",
    "NestedGroupModelForm",
    "OrganizationalModelForm",
    "PrimaryModelForm",
    "TenancyForm",
)
