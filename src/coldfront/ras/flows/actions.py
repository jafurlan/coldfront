# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from django.utils.translation import gettext_lazy as _

from coldfront.flows.actions import FlowAction


class RequestObject(FlowAction):
    """
    Perform a Request transition on an object.
    """

    name = "request"
    label = _("Request")
    multi = False
    transition = "request"
    permissions_required = {"request"}


class ApproveObject(FlowAction):
    """
    Perform an Approve transition on an object.
    """

    name = "approve"
    label = _("Approve")
    multi = False
    transition = "approve"
    permissions_required = {"approve"}


class DenyObject(FlowAction):
    """
    Perform a Deny transition on an object.
    """

    name = "deny"
    label = _("Deny")
    multi = False
    transition = "deny"
    permissions_required = {"deny"}


class ActivateObject(FlowAction):
    """
    Perform an Activate transition on an object.
    """

    name = "activate"
    label = _("Activate")
    multi = False
    transition = "activate"
    permissions_required = {"activate"}


class RenewObject(FlowAction):
    """
    Perform a Renew transition on an object.
    """

    name = "renew"
    label = _("Renew")
    multi = False
    transition = "renew"
    permissions_required = {"renew"}


class RevokeObject(FlowAction):
    """
    Perform a Revoke transition on an object.
    """

    name = "revoke"
    label = _("Revoke")
    multi = False
    transition = "revoke"
    permissions_required = {"revoke"}


class ReviewObject(FlowAction):
    """
    Perform a Review transition on an object.
    """

    name = "review"
    label = _("Review")
    multi = False
    transition = "review"
    permissions_required = {"change"}


class ApproveChange(FlowAction):
    """
    Perform an Approve transition on an AllocationChangeRequest.
    """

    name = "approve"
    label = _("Approve Change")
    multi = False
    transition = "approve"
    permissions_required = {"approve"}


class DenyChange(FlowAction):
    """
    Perform a Deny transition on an AllocationChangeRequest.
    """

    name = "deny"
    label = _("Deny Change")
    multi = False
    transition = "deny"
    permissions_required = {"deny"}


class ApplyChange(FlowAction):
    """
    Perform an Apply transition on an AllocationChangeRequest.
    """

    name = "apply"
    label = _("Apply Change")
    multi = False
    transition = "apply"
    permissions_required = {"apply"}
