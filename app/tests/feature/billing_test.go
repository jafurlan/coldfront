// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/plugins/billing"
	"coldfront.dev/plugins/slurm"

	"app/tests"
)

func TestAStatementChargesForWhatWasUsed(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	field := costCenter()
	save(t, client, &field)
	cluster := slurm.Cluster{Name: "glacier"}
	save(t, client, &cluster)
	november, _ := date.Parse("2026-11-01")
	client.TravelTo(november.AddDays(29).In(date.Now(client.Context()).Location()).Add(day / 2))

	allocate := func(resourceType string, resourceID int64, extension map[string]any) int64 {
		request := s.request("")
		request["resource_type"], request["resource_id"], request["extension"] = resourceType, resourceID, extension
		request["custom_fields"] = map[string]any{"cost_center": "BIO-7"}
		id := s.submit(t, client, request)
		client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()

		return id
	}
	record := func(id int64, day date.Date, used int64) {
		save(t, client, &models.UsageRecord{AllocationID: id, RecordedOn: day, Used: used, Allowance: used})
	}
	space := allocate("storage.resource", s.resource.ID, map[string]any{"hard_limit_bytes": "10 TB"})
	hours := allocate("slurm.cluster", cluster.ID, map[string]any{"cpu_hours": "9000"})
	for days := range 15 {
		record(space, november.AddDays(days), 4*terabyte)
	}
	record(hours, november.AddDays(-1), 1000)
	record(hours, november.AddDays(10), 2500)
	record(hours, november.AddDays(20), 3000)
	record(hours, november.AddDays(30), 8000)

	rates := map[string]any{"values": map[string]any{
		fmt.Sprintf("storage_resource_%d", s.resource.ID): "5", fmt.Sprintf("slurm_cluster_%d", cluster.ID): "12.50",
	}}
	client.ActingAs(&s.owner).PutJSON("/billing/rates", rates).AssertForbidden()
	client.ActingAs(&s.admin).PutJSON("/billing/rates", rates).AssertValid()
	client.ActingAs(&s.admin).Get("/billing/rates").AssertProp(fmt.Sprintf("values.slurm_cluster_%d", cluster.ID), "12.50")

	client.Command("billing:issue --month=2026-11").AssertFailed()
	client.Travel(5 * day)
	client.Command("billing:issue").AssertSuccessful()
	client.Command("billing:issue").AssertSuccessful()
	client.AssertDatabaseCount("billing_statements", 1)

	// 4 TB for half of the month is 2 TB at $5.00, and 2,000 hours at $12.50 for 1,000 is $25.00.
	client.AssertDatabaseHas("billing_statements", db.Values{"project_id": s.project.ID, "month": november, "total_cents": 35_00})
	statement, err := model.Query[billing.Statement]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	path := fmt.Sprintf("/billing/statements/%d", statement.ID)
	client.ActingAs(&s.owner).Get(path).AssertOK().
		AssertProp("costCenters.0.name", "BIO-7").
		AssertProp("costCenters.0.lines.0.quantity", "2.00 TB").
		AssertProp("costCenters.0.lines.1.amount", "$25.00").
		AssertProp("statement.total", "$35.00")
	client.ActingAs(&s.outsider).Get(path).AssertNotFound()

	rates["values"] = map[string]any{fmt.Sprintf("storage_resource_%d", s.resource.ID): "500"}
	client.ActingAs(&s.admin).PutJSON("/billing/rates", rates).AssertValid()
	client.AssertDatabaseCount("billing_rates", 1)
	client.ActingAs(&s.owner).Get(path).AssertProp("statement.total", "$35.00")
}

func TestOnlyOwnersAndAdministratorsSeeCharges(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	if err := model.Attach(client.Context(), &s.project, "members", s.outsider.ID); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&s.owner).Get(projectPath(s.project.ID)).AssertProp("slots.aside.1.component", "plugins/billing/ChargesCard")
	client.ActingAs(&s.outsider).Get(projectPath(s.project.ID)).AssertOK().AssertPropMissing("slots.aside.1")
}
