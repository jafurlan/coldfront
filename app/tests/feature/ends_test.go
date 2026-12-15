// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/notificationtest"

	"coldfront.dev/core/notifications"
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

const day = 24 * 60 * 60 * 1e9

func (s site) activateUntil(t *testing.T, client *laraveltest.Client, days int) int64 {
	t.Helper()
	request := s.request("1 TB")
	request["ends_on"] = date.Today(client.Context()).AddDays(days)
	id := s.submit(t, client, request)
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()

	return id
}

func TestAnAllocationExpiresAfterItsLastDay(t *testing.T) {
	backend := &recorder{}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	sent := notificationtest.New(client)
	s := populate(t, client)
	id := s.activateUntil(t, client, 2)

	client.Travel(2 * day).Command("allocations:end").AssertSuccessful()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active"})

	client.Travel(day).Command("allocations:end").AssertSuccessful()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "expired"})
	if backend.removed != 1 {
		t.Fatalf("the quota was removed %d times, want once", backend.removed)
	}
	sent.AssertSentTo[notifications.AllocationExpired](&s.owner)
}

func TestARenewalKeepsAnAllocationUntilItIsDecided(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.activateUntil(t, client, 2)
	client.ActingAs(&s.owner).Get(allocationPath(id)+"/change-requests/create?renew=1").
		AssertProp("endsOn", date.Today(client.Context()).AddDays(2).AddYears(1))
	status := s.askForChange(t, client, id, change("1 TB", date.Today(client.Context()).AddDays(90)))

	client.Travel(5 * day).Command("allocations:end").AssertSuccessful()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "active"})

	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "denied"}).AssertValid()
	client.Command("allocations:end").AssertSuccessful()
	client.AssertDatabaseHas("allocations", db.Values{"id": id, "status": "expired"})
}

func TestEachReminderIsSentOnceForEachEndDate(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
	s := populate(t, client)
	id := s.activateUntil(t, client, 40)
	expect := func(total int) {
		t.Helper()
		client.Command("allocations:end").AssertSuccessful()
		client.Command("allocations:end").AssertSuccessful()
		sent.AssertSentTimes[notifications.AllocationEndsSoon](total)
	}

	expect(0)
	client.Travel(12 * day)
	expect(1)
	client.Travel(23 * day)
	expect(2)

	status := s.askForChange(t, client, id, change("1 TB", date.Today(client.Context()).AddDays(29)))
	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertValid()
	expect(3)
}
