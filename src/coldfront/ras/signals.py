# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

import logging
from datetime import timedelta

from django.conf import settings
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import Signal, receiver
from django.utils.translation import gettext_lazy as _

from coldfront.context import current_request
from coldfront.ras.models import Project, ProjectInvite, ProjectUser
from coldfront.spa.routes import spa_path
from coldfront.utils.email import send_email_template

logger = logging.getLogger(__name__)

# Signals the allocation status has changed
allocation_status_change = Signal()

# Signals the allocation change request status has changed
allocation_change_request_status_change = Signal()


def sync_group_membership(group, user):
    """
    Make ``user``'s membership of ``group`` match the projects that carry it.

    Reconciles rather than applies a delta: it asks the database whether any project with this
    group still lists this user, and adds or removes them to match. That is what makes it safe to
    call from every receiver below with both the old and the new value -- a delta would have to
    know which of a dozen callers it was answering, and two projects sharing one group is exactly
    where per-caller reasoning has gone wrong before.

    Both ``add_member`` and ``remove_member`` return early when there is nothing to do, so a call
    that changes nothing costs a query and fires no ``group_membership_changed`` signal.
    """
    if group is None or user is None:
        return

    if Project.objects.filter(group=group, users__user=user).exists():
        group.add_member(user)
    else:
        group.remove_member(user)


@receiver(pre_save, sender=Project)
def on_project_pre_save(sender, instance, **kwargs):
    """Signals for Project group FK change tracking."""
    if instance.pk is None:
        return
    try:
        old = Project.objects.get(pk=instance.pk)
        instance._old_group = old.group
    except Project.DoesNotExist:
        pass


@receiver(post_save, sender=Project)
def on_project_group_changed(sender, instance, **kwargs):
    old_group = getattr(instance, "_old_group", None)
    if old_group == instance.group:
        return

    for project_user in ProjectUser.objects.filter(project=instance).select_related("user"):
        sync_group_membership(old_group, project_user.user)
        sync_group_membership(instance.group, project_user.user)


@receiver(pre_save, sender=ProjectUser)
def on_project_user_pre_save(sender, instance, **kwargs):
    """
    Remember which group this membership currently grants, before the save changes it.

    Both FKs can move: an edit can point the row at a different project, or at a different user.
    Either leaves someone holding a group they are no longer entitled to, and after the save there
    is nothing left to say who.
    """
    instance._previous_membership = None
    if instance.pk is None:
        return

    previous = ProjectUser.objects.filter(pk=instance.pk).select_related("project__group", "user").first()
    if previous is not None:
        instance._previous_membership = (previous.project.group, previous.user)


@receiver(post_save, sender=ProjectUser)
def on_project_user_saved(sender, instance, **kwargs):
    """
    Keep group membership in step with project membership, for every caller.

    This lived in four ``post()`` methods of the project views, which meant the HTML UI synced
    groups and the REST API silently did not -- so a ProjectUser created through ``POST
    /api/ras/project-users/`` left the user out of the project's group. At the model layer it
    covers the HTML views, DRF single and bulk writes, imports, the admin and the shell at once.
    """
    previous = getattr(instance, "_previous_membership", None)
    if previous is not None:
        sync_group_membership(*previous)

    sync_group_membership(instance.project.group, instance.user)


@receiver(post_delete, sender=ProjectUser)
def on_project_user_deleted(sender, instance, **kwargs):
    """
    Membership ended, so the group may have to let the user go.

    Deleting a project reaches here too, through the cascade: Django removes the child rows before
    signalling, so the reconciliation query already sees them gone. That is new -- deleting a
    project used to leave its members in its group -- and it is the consistent answer.
    """
    sync_group_membership(instance.project.group, instance.user)


@receiver(post_save, sender=ProjectInvite)
def on_project_invite_created(sender, instance, created, **kwargs):
    """Sends the invite email (with the raw, non-persisted token) when a new invite is created, whether via the add form, bulk import, or quick add."""
    if not created:
        return

    request = current_request.get()
    if request is None:
        return

    # The raw token is only present on a freshly-created instance.
    token = instance.get_raw_token()
    if not token:
        logger.error("No raw token available for invite %s; email not sent", instance.pk)
        return

    subject = _("You have been invited to join a project")
    # The client owns this URL. The page behind it is not built yet -- see the architecture note.
    invite_path = spa_path("invites", "accept", token)
    accept_url = request.build_absolute_uri(invite_path)
    context = {
        "project": instance.project,
        "expire_date": instance.created + timedelta(seconds=settings.INVITE_CODE_EXPIRE_SECONDS),
        "invite": instance,
        "button_link": accept_url,
        "attributes": {
            "Project": instance.project.name,
        },
    }

    try:
        send_email_template(context, "project_invite", subject, [instance.email])
    except Exception:
        logger.exception("Failed to send invite email for %s", instance.email)
