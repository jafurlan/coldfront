# SPDX-FileCopyrightText: (C) DigitalOcean, LLC
# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

from coldfront.api.utils import get_related_object_by_attrs
from coldfront.core.models import Tag

from .base import BaseModelSerializer

__all__ = (
    "NestedTagSerializer",
    "WritableNestedSerializer",
)


class WritableNestedSerializer(BaseModelSerializer):
    """
    Represents an object related through a ForeignKey field. On write, it accepts a primary key (PK) value or a
    dictionary of attributes which can be used to uniquely identify the related object. This class should be
    subclassed to return a full representation of the related object on read.
    """

    # These only ever appear embedded in another object, which is answered for by its own
    # permitted_actions; describing them as carrying the key would make the schema promise one
    # that is never rendered.
    reports_permitted_actions = False

    def to_internal_value(self, data):
        queryset = self.Meta.model.objects.all()
        return get_related_object_by_attrs(queryset, data)


# Declared here for use by PrimaryModelSerializer
class NestedTagSerializer(WritableNestedSerializer):
    class Meta:
        model = Tag
        fields = ["id", "url", "display_url", "display", "name", "slug", "color"]
