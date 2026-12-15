// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/workflowtest"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

func TestAnApprovedRequestIsProvisionedAndActivated(t *testing.T) {
	backend := &recorder{}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	s := populate(t, client)

	id := s.submit(t, client, s.request("10 TB"))
	client.AssertDatabaseHas("storage_quotas", db.Values{"allocation_id": id, "hard_limit_bytes": 10 * terabyte})

	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"})
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active"})
	if len(backend.set) != 1 || backend.set[0] != 10*terabyte {
		t.Fatalf("quotas set: %v, want one of 10 TB", backend.set)
	}

	client.ActingAs(&s.owner).Get(allocationPath(id)).AssertOK().AssertInertia("Allocations/Show").
		AssertProp("summary.resource", "Research storage").
		AssertProp("slots.aside.0.component", "plugins/storage/UsageCard").
		AssertProp("slots.aside.0.props.percent", 10)

	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "allocation", "action": "created", "user_id": s.owner.ID})
	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "allocation", "action": "updated", "user_id": s.admin.ID})
	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "allocation", "action": "updated", "user_id": nil})
}

func TestOnlyAdministratorsDecideRequests(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	client.ActingAs(&s.owner).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertForbidden()
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "active"}).AssertInvalid("status")
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "revoked"}).AssertInvalid("rejection")

	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "requested"})
}

func TestApprovalOverCapacityIsRejected(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	first := s.submit(t, client, s.request("60 TB"))
	second := s.submit(t, client, s.request("60 TB"))

	approve := map[string]string{"status": "approved"}
	client.ActingAs(&s.admin).PutJSON(statusPath(first), approve)
	client.ActingAs(&s.admin).PutJSON(statusPath(second), approve).
		AssertInvalidMessage("rejection", "Research storage has 40 TB free")

	client.AssertDatabaseHas("allocations", db.Values{"id": first, "status": "active"})
	client.AssertDatabaseHas("allocations", db.Values{"id": second, "status": "requested"})
}

func TestAFailedProvisioningStepIsRetriedOnce(t *testing.T) {
	backend := &recorder{failures: 1}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))
	_, err := db.Table("allocations").WhereEq("id", id).Update(client.Context(), db.Values{"status": models.Approved})
	if err != nil {
		t.Fatal(err)
	}

	run := workflowtest.Start(client, allocations.Provision{AllocationID: id})
	run.AssertRetrying("provision")
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "approved"})

	client.Travel(time.Minute)
	run.Advance().AssertCompleted()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active"})

	if len(backend.set) != 1 {
		t.Fatalf("the quota was set %d times, want 1", len(backend.set))
	}
}

func TestRepeatingAStatusRunsItsWorkflowAgain(t *testing.T) {
	backend := &recorder{}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))
	if _, err := db.Table("allocations").WhereEq("id", id).Update(client.Context(), db.Values{"status": models.Approved}); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active"})

	for range 2 {
		client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "revoked"}).AssertValid()
	}
	if len(backend.set) != 1 || backend.removed != 2 {
		t.Fatalf("set %d and removed %d times, want 1 and 2", len(backend.set), backend.removed)
	}
}
