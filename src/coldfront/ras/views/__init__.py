# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from .allocations import AllocationEditView, AllocationListView, AllocationView
from .change_requests import AllocationChangeRequestTabView
from .invites import ProjectInviteTabView
from .projects import (
    ProjectAllocationTabView,
    ProjectEditView,
    ProjectListView,
    ProjectUserTabView,
    ProjectView,
)

__all__ = (
    "AllocationChangeRequestTabView",
    "AllocationEditView",
    "AllocationListView",
    "AllocationView",
    "ProjectAllocationTabView",
    "ProjectEditView",
    "ProjectInviteTabView",
    "ProjectListView",
    "ProjectUserTabView",
    "ProjectView",
)
