# SPDX-FileCopyrightText: (C) University at Buffalo
#
# SPDX-License-Identifier: Apache-2.0


from django.utils.translation import gettext_lazy as _

from coldfront.ras.models import Allocation
from coldfront.registry import register_model_view
from coldfront.slurm.models import (
    SlurmAssociation,
)
from coldfront.views import generic
from coldfront.views.object_actions import EditObject
from coldfront.views.utils import ViewTab, get_action_url

#
# Slurm QOS
#


#
# Slurm clusters
#


def _count_active_assocs(cluster):
    """Count active associations for a cluster (for the tab badge)."""
    from coldfront.slurm.dump import _get_active_associations

    return len(_get_active_associations(cluster))


#
# Slurm partitions
#


#
# Slurm accounts
#


#
# Slurm associations
#


#
# Slurm users
#


@register_model_view(Allocation, "slurm-association", path="slurm-association")
class AllocationSlurmAssociationView(generic.ObjectView):
    """
    An allocation's Slurm association, shown as a tab of the allocation.

    The same shape as the storage-quota tab: the header belongs to the allocation, the record
    beneath it does not. See `AllocationStorageQuotaView` for what `record` buys.
    """

    inertia = True
    component_model = SlurmAssociation
    queryset = Allocation.objects.all()
    template_name = "slurm/allocation/slurm_association.html"
    tab = ViewTab(
        label=_("Slurm Association"),
        visible=lambda obj: obj.slurm_slurmassociation_extensions.exists(),
        permission="slurm.view_slurmassociation",
        weight=500,
    )

    def get_permitted_actions(self, request, model=None, actions=None):
        # Actions target the SlurmAssociation, not the Allocation
        return super().get_permitted_actions(request, model=SlurmAssociation, actions=(EditObject,))

    def get_extra_context(self, request, instance):
        record = instance.slurm_slurmassociation_extensions.first()
        return_url = get_action_url(instance, action="slurm-association", kwargs={"pk": instance.pk})
        return {
            "record": record,
            "model": SlurmAssociation,
            "return_url": return_url,
        }
