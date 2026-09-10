# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0

"""
Inertia.js support for ColdFront.

This package holds the server side of the React frontend: the JSON encoder, the asset version
calculation, and (in later phases) the serializers that turn ColdFront's view context into
Inertia page props.

Nothing in here is imported by the Django-template UI, so it must stay import-light: it is
referenced from ``coldfront.config.inertia`` while settings are still being assembled.
"""
