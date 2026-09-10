# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Installed plugins, as the admin page sees them.

Plain serializers rather than model serializers: a plugin is not a row anywhere, it is a
``PluginConfig`` read out of ``settings.PLUGINS`` at startup. They exist so drf-spectacular has
something to introspect and the generated client gets real types -- the same reason the rest of
the API uses serializers, applied to a source that happens not to be a database.

Field names are the ones the page needs, not the ones the catalog dataclass happens to carry:
``config_name`` is the dotted import path and the identifier a plugin is addressed by, so it is
``name`` here, and ``title_long``/``title_short`` are one ``title``.
"""

from rest_framework import serializers

__all__ = (
    "InstalledPluginSerializer",
    "PluginAuthorSerializer",
    "PluginReleaseSerializer",
    "PluginUIEntrySerializer",
)


class PluginAuthorSerializer(serializers.Serializer):
    name = serializers.CharField()
    url = serializers.CharField(allow_blank=True)


class PluginReleaseSerializer(serializers.Serializer):
    """One published release. Empty for a plugin ColdFront only knows about because it is installed."""

    version = serializers.CharField()
    date = serializers.DateTimeField(allow_null=True)
    coldfront_min_version = serializers.CharField(allow_blank=True)
    coldfront_max_version = serializers.CharField(allow_blank=True)


class PluginUIEntrySerializer(serializers.Serializer):
    """
    One React bundle the plugin offers the SPA.

    ``compatible`` is the check that decides whether the host ever issues ``import()`` for the
    bundle, and ``reason`` is why it did not -- which is the question this page exists to answer
    when a plugin is installed and its UI is nowhere to be seen.
    """

    id = serializers.CharField()
    module = serializers.CharField()
    css = serializers.ListField(child=serializers.CharField())
    sdk = serializers.CharField()
    compatible = serializers.BooleanField()
    reason = serializers.CharField(allow_null=True)


class InstalledPluginSerializer(serializers.Serializer):
    #: The dotted import path, which is both the ``PLUGINS`` entry and the detail-page lookup key.
    name = serializers.CharField(source="config_name")
    title = serializers.CharField(source="title_long")
    summary = serializers.CharField(source="tag_line")
    description = serializers.CharField(source="description_short")
    author = PluginAuthorSerializer(allow_null=True)
    homepage_url = serializers.CharField(allow_blank=True)
    installed_version = serializers.CharField(allow_blank=True)
    coldfront_min_version = serializers.CharField(allow_blank=True)
    coldfront_max_version = serializers.CharField(allow_blank=True)
    #: Listed in ``settings.PLUGINS``.
    is_local = serializers.BooleanField()
    #: Got as far as being registered. False means it was configured and then refused at startup --
    #: a version mismatch, most often -- which is the one state this page must not hide.
    is_loaded = serializers.BooleanField()
    is_certified = serializers.BooleanField()
    ui = PluginUIEntrySerializer(many=True)
    releases = PluginReleaseSerializer(many=True, source="release_recent_history")
