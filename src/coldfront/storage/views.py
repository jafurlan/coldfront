# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from django.utils.translation import gettext_lazy as _

from coldfront.ras.models import Allocation
from coldfront.registry import register_model_view
from coldfront.storage.models import (
    StorageQuota,
)
from coldfront.views import generic
from coldfront.views.object_actions import EditObject
from coldfront.views.utils import ViewTab, get_action_url

#
# Storage Resources
#


#
# Storage Clusters
#


#
# Storage Quotas
#


#
# Storage Snapshot Policies
#


@register_model_view(Allocation, "storage-quota", path="storage-quota")
class AllocationStorageQuotaView(generic.ObjectView):
    """
    An allocation's storage quota, shown as a tab of the allocation.

    The page's object is the allocation -- that is what the title, breadcrumbs and tab strip are
    about -- but its content is a different record. `record` is the generic name for that, so the
    React detail page renders this tab without a component of its own.
    """

    inertia = True
    component_model = StorageQuota
    queryset = Allocation.objects.all()
    template_name = "storage/allocation/storage_quota.html"
    tab = ViewTab(
        label=_("Storage Quota"),
        visible=lambda obj: obj.storage_storagequota_extensions.exists(),
        permission="storage.view_storagequota",
        weight=100,
    )

    def get_permitted_actions(self, request, model=None, actions=None):
        # Actions target the StorageQuota, not the Allocation
        return super().get_permitted_actions(request, model=StorageQuota, actions=(EditObject,))

    def get_extra_context(self, request, instance):
        record = instance.storage_storagequota_extensions.first()
        return_url = get_action_url(instance, action="storage-quota", kwargs={"pk": instance.pk})
        return {
            "record": record,
            # Names the card and its empty state. An allocation need not have a quota, and then
            # the model is the only thing left that can say what is missing.
            "model": StorageQuota,
            "return_url": return_url,
        }
