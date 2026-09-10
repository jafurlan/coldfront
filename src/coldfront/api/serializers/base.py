# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from functools import cached_property

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from coldfront.api.permissions import PERMITTED_ACTIONS_FIELD, ObjectPermissionsField
from coldfront.api.tabs import TABS_FIELD, ObjectTabsField
from coldfront.api.utils import get_related_object_by_attrs

from .fields import ColdFrontAPIHyperlinkedIdentityField, ColdFrontURLHyperlinkedIdentityField

__all__ = (
    "BaseModelSerializer",
    "ValidatedModelSerializer",
)


class BaseModelSerializer(serializers.ModelSerializer):
    url = ColdFrontAPIHyperlinkedIdentityField()
    display_url = ColdFrontURLHyperlinkedIdentityField()
    display = serializers.SerializerMethodField(read_only=True)
    permitted_actions = ObjectPermissionsField()
    tabs = ObjectTabsField()

    #: Set to False on serializers that only ever appear inside another object, so that they are
    #: not described as carrying keys they never render.
    reports_permitted_actions = True

    def __init__(
        self,
        *args,
        nested=False,
        fields=None,
        omit=None,
        include_permissions=False,
        include_transitions=False,
        include_tabs=False,
        **kwargs,
    ):
        """
        Extends the base __init__() method to support dynamic fields.

        :param nested: Set to True if this serializer is being employed within a parent serializer
        :param fields: An iterable of fields to include when rendering the serialized object, If nested is
            True but no fields are specified, Meta.brief_fields will be used.
        :param omit: An iterable of fields to omit from the serialized object
        :param include_permissions: Add a ``permitted_actions`` object saying what the requesting
            user may do with each returned object. Opt-in on lists; see ObjectPermissionsField.
        :param include_transitions: Resolve the workflow transitions available on each object.
        :param include_tabs: Resolve each object's detail-page tabs. Single objects only.
        """
        self.nested = nested
        self._include_fields = fields or []
        self._omit_fields = omit or []
        self._include_permissions = include_permissions and not nested
        self._include_transitions = include_transitions and not nested
        self._include_tabs = include_tabs and not nested

        # Disable validators for nested objects (which already exist)
        if self.nested:
            self.validators = []

        # If this serializer is nested but no fields have been specified,
        # default to using Meta.brief_fields (if set)
        if self.nested and not fields and not omit:
            self._include_fields = getattr(self.Meta, "brief_fields", None)

        super().__init__(*args, **kwargs)

    def to_internal_value(self, data):

        # If initialized as a nested serializer, we should expect to receive the attrs or PK
        # identifying a related object.
        if self.nested:
            queryset = self.Meta.model.objects.all()
            return get_related_object_by_attrs(queryset, data)

        return super().to_internal_value(data)

    @cached_property
    def fields(self):
        """
        Override the fields property to return only specifically requested fields if needed.
        """
        fields = super().fields

        # Include only requested fields
        if self._include_fields:
            for field_name in set(fields) - set(self._include_fields):
                fields.pop(field_name, None)

        # Remove omitted fields
        for field_name in set(self._omit_fields):
            fields.pop(field_name, None)

        return fields

    def get_field_names(self, declared_fields, info):
        """
        Append ``permitted_actions`` and ``tabs`` to every non-nested serializer's fields.

        Doing it here rather than in each ``Meta.fields`` keeps forty serializers from having to
        list it, and keeps it in the OpenAPI schema unconditionally so the generated client has a
        type for it. It costs nothing when unused: the field resolves to null without touching the
        database unless the request asked for it.

        The name deliberately avoids ``permissions``, which ``users.Group`` already uses for its
        own ObjectPermission relation.
        """
        names = super().get_field_names(declared_fields, info)
        if self.nested or not self.reports_permitted_actions:
            return names
        extra = [name for name in (PERMITTED_ACTIONS_FIELD, TABS_FIELD) if name not in names]
        return [*names, *extra]

    @extend_schema_field(OpenApiTypes.STR)
    def get_display(self, obj):
        return str(obj)


class ValidatedModelSerializer(BaseModelSerializer):
    """
    Extends the built-in ModelSerializer to enforce calling full_clean() on a copy of the associated instance during
    validation. (DRF does not do this by default; see https://github.com/encode/django-rest-framework/issues/3144)
    """

    # Bypass DRF's built-in validation of unique constraints due to DRF bug #9410. Rely instead
    # on our own custom model validation (below).
    def get_unique_together_constraints(self, model):
        return []

    def validate(self, data):

        # Skip validation if we're being used to represent a nested object
        if self.nested:
            return data

        attrs = data.copy()

        # Remove custom field data (if any) prior to model validation
        attrs.pop("custom_fields", None)

        # Skip ManyToManyFields
        opts = self.Meta.model._meta
        m2m_values = {}
        for field in [*opts.local_many_to_many, *opts.related_objects]:
            if field.name in attrs:
                m2m_values[field.name] = attrs.pop(field.name)

        # Run clean() on an instance of the model
        if self.instance is None:
            instance = self.Meta.model(**attrs)
        else:
            instance = self.instance
            for k, v in attrs.items():
                setattr(instance, k, v)
        instance._m2m_values = m2m_values
        # Skip uniqueness validation of individual fields inside `full_clean()` (this is handled by the serializer)
        instance.full_clean(validate_unique=False)

        return data
