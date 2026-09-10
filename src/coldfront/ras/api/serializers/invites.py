# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from coldfront.api.serializers import ChangeLogMessageSerializer, ValidatedModelSerializer
from coldfront.ras.models import ProjectInvite
from coldfront.users.api.serializers import UserSerializer

from .projects import ProjectSerializer

__all__ = ("ProjectInviteSerializer",)


class ProjectInviteSerializer(ChangeLogMessageSerializer, ValidatedModelSerializer):
    project = ProjectSerializer(nested=True)
    invited_by = UserSerializer(nested=True, required=False, allow_null=True, default=None)
    status = serializers.SerializerMethodField()

    class Meta:
        model = ProjectInvite
        fields = [
            "id",
            "url",
            "display_url",
            "display",
            "email",
            "project",
            "invited_by",
            "status",
            "accepted_at",
            "created",
            "last_updated",
        ]
        # The secret invite code (code_hash) is intentionally never exposed.
        brief_fields = ("id", "url", "display", "email", "project")

    @extend_schema_field(serializers.ChoiceField(choices=["pending", "expired", "accepted"]))
    def get_status(self, obj):
        """
        Pending, expired or accepted.

        Derived rather than stored, so it is not a model field the serializer would pick up on its
        own -- but `ProjectInviteTable` has shown it as a badge since the model existed, and a
        client rebuilding that table has no way to compute it: expiry is measured against
        `INVITE_CODE_EXPIRE_SECONDS`, a server setting. It costs no query.
        """
        return obj.get_status()
