// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

func change(space string, endsOn any) map[string]any {
	return map[string]any{"reason": "More runs", "ends_on": endsOn, "extension": map[string]any{"hard_limit_bytes": space}}
}

func (s site) askForChange(t *testing.T, client *laraveltest.Client, id int64, form map[string]any) string {
	t.Helper()
	client.ActingAs(&s.owner).PostJSON(allocationPath(id)+"/change-requests", form).AssertValid()
	request, err := model.Query[models.ChangeRequest]().OrderByDesc("id").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return fmt.Sprintf("/change-requests/%d/status", request.ID)
}

func TestAnApprovedChangeIsAppliedToTheBackend(t *testing.T) {
	backend := &recorder{}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	s := populate(t, client)
	id := s.activate(t, client, "10 TB")
	end := date.Today(client.Context()).AddDays(90)

	client.ActingAs(&s.owner).Get(allocationPath(id)+"/change-requests/create").AssertOK().AssertProp("values.hard_limit_bytes", "10 TB")
	status := s.askForChange(t, client, id, change("20 TB", end))
	client.ActingAs(&s.owner).Get(allocationPath(id)).
		AssertProp("openChange.status", "requested").
		AssertProp("openChange.changes.1", map[string]string{"label": "Space", "from": "10 TB", "to": "20 TB"})
	client.AssertDatabaseHas("storage_quotas", db.Values{"allocation_id": id, "hard_limit_bytes": 10 * terabyte})

	client.ActingAs(&s.owner).PutJSON(status, map[string]string{"status": "approved"}).AssertForbidden()
	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertValid()

	client.AssertDatabaseHas("storage_quotas", db.Values{"allocation_id": id, "hard_limit_bytes": 20 * terabyte})
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active", "ends_on": end})
	client.AssertDatabaseHas("change_requests", db.Values{"allocation_id": id, "status": "applied"})
	if len(backend.set) != 2 || backend.set[1] != 20*terabyte {
		t.Fatalf("quotas set: %v, want 10 TB and then 20 TB", backend.set)
	}
	client.ActingAs(&s.outsider).Get("/change-requests").AssertPropMissing("changeRequests.data.0")
	client.ActingAs(&s.owner).Get("/change-requests?status=applied").AssertProp("changeRequests.data.0.changes.1.to", "20 TB")
}

func TestAChangeOverCapacityChangesNothing(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.activate(t, client, "60 TB")
	status := s.askForChange(t, client, id, change("101 TB", date.Today(client.Context()).AddDays(5)))

	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertInvalidMessage("rejection", "40 TB free")

	client.AssertDatabaseHas("storage_quotas", db.Values{"allocation_id": id, "hard_limit_bytes": 60 * terabyte})
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "ends_on": nil})
	client.AssertDatabaseHas("change_requests", db.Values{"allocation_id": id, "status": "requested"})

	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "denied"}).AssertValid()
	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertInvalidMessage("rejection", "already denied")
}

func TestAChangeIsRefusedWhenItCannotApply(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	waiting := s.submit(t, client, s.request("1 TB"))
	id := s.activate(t, client, "1 TB")
	ask := func(allocation int64, form map[string]any) *webtest.Response {
		return client.ActingAs(&s.owner).PostJSON(allocationPath(allocation)+"/change-requests", form)
	}

	ask(waiting, change("2 TB", nil)).AssertInvalidMessage("rejection", "Only an active allocation")
	ask(id, change("1 TB", nil)).AssertInvalidMessage("rejection", "at least one other value")
	ask(id, change("lots", nil)).AssertInvalid("extension.hard_limit_bytes")
	ask(id, change("2 TB", nil)).AssertValid()
	ask(id, change("3 TB", nil)).AssertInvalidMessage("rejection", "already has an open change request")
	client.ActingAs(&s.outsider).PostJSON(allocationPath(id)+"/change-requests", change("2 TB", nil)).AssertNotFound()
}
