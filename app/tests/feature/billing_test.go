// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"strings"
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/notificationtest"
	"go.laravel.com/webtest"

	"coldfront.dev/core/models"
	"coldfront.dev/plugins/billing"
	"coldfront.dev/plugins/slurm"

	"app/tests"
)

func TestAnInvoiceChargesForWhatWasUsed(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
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

	client.Command("billing:draft --month=2026-11").AssertFailed()
	client.Travel(5 * day)
	client.Command("billing:draft").AssertSuccessful()
	client.Command("billing:draft").AssertSuccessful()
	client.AssertDatabaseCount("billing_invoices", 1)

	// 4 TB for half of the month is 2 TB at $5.00, and 2,000 hours at $12.50 for 1,000 is $25.00.
	client.AssertDatabaseHas("billing_invoices", db.Values{"project_id": s.project.ID, "month": november, "total_cents": 35_00, "status": "draft"})
	path := invoicePath(t, client)
	client.ActingAs(&s.owner).Get(path).AssertNotFound()
	client.ActingAs(&s.owner).Get("/billing/invoices").AssertPropMissing("invoices.data.0")
	client.ActingAs(&s.owner).PutJSON(path+"/status", map[string]any{"status": "sent"}).AssertForbidden()

	allowance := map[string]any{"resource": fmt.Sprintf("storage.resource:%d", s.resource.ID), "quantity": "512 GB"}
	client.ActingAs(&s.admin).PostJSON("/billing/allowances", allowance).AssertValid()
	for _, discount := range []map[string]any{
		{"reason": "Everyone", "percent": 50, "amount": map[string]any{"dollars": ""}},
		{"reason": "Founding member", "project_id": s.project.ID, "percent": nil, "amount": map[string]any{"dollars": "10"}},
	} {
		client.ActingAs(&s.admin).PostJSON("/billing/discounts", discount).AssertValid()
	}
	client.ActingAs(&s.admin).PostJSON("/billing/discounts", map[string]any{"reason": "Both", "percent": 5, "amount": map[string]any{"dollars": "1"}}).AssertInvalid("percent")
	client.ActingAs(&s.admin).PutJSON(path+"/lines", nil).AssertValid()
	client.ActingAs(&s.admin).PutJSON(path+"/status", map[string]any{"status": "sent"}).AssertValid()
	sent.AssertSentTo[billing.InvoiceSent](&s.owner)

	// Half a TB is free, which leaves $7.50 and $25.00. The project's discount wins and takes $10.00 off once.
	client.ActingAs(&s.owner).Get(path).AssertOK().
		AssertProp("costCenters.0.name", "BIO-7").
		AssertProp("costCenters.0.lines.0.quantity", "2.00 TB").
		AssertProp("costCenters.0.lines.1.amount", "-$2.50").
		AssertProp("costCenters.0.lines.2.amount", "-$7.50").
		AssertProp("costCenters.0.lines.3.amount", "$25.00").
		AssertProp("costCenters.0.lines.4.amount", "-$2.50").
		AssertProp("invoice.total", "$22.50")
	client.ActingAs(&s.outsider).Get(path).AssertNotFound()

	rates["values"] = map[string]any{fmt.Sprintf("storage_resource_%d", s.resource.ID): "500"}
	client.ActingAs(&s.admin).PutJSON("/billing/rates", rates).AssertValid()
	client.AssertDatabaseCount("billing_rates", 1)
	client.ActingAs(&s.admin).PutJSON(path+"/lines", nil).AssertInvalid("rejection")
	client.ActingAs(&s.owner).Get(path).AssertProp("invoice.total", "$22.50")
}

func invoicePath(t *testing.T, client *laraveltest.Client) string {
	t.Helper()
	invoice, err := model.Query[billing.Invoice]().OrderByDesc("id").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return fmt.Sprintf("/billing/invoices/%d", invoice.ID)
}

func TestInvoicesArePaidOrVoided(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.activate(t, client, "10 TB")
	month := date.Of(date.FirstOfMonth(date.Now(client.Context()))).AddMonths(-1)
	save(t, client, &models.UsageRecord{AllocationID: id, RecordedOn: month, Used: 10 * terabyte, Allowance: 10 * terabyte})
	save(t, client, &billing.Rate{ResourceType: "storage.resource", ResourceID: s.resource.ID, PriceCents: 100_00})
	draft := func() string {
		t.Helper()
		client.ActingAs(&s.admin).PostJSON("/billing/invoices", map[string]any{"month": month}).AssertValid()

		return invoicePath(t, client)
	}
	set := func(path string, form map[string]any) *webtest.Response {
		return client.ActingAs(&s.admin).PutJSON(path+"/status", form)
	}

	first := draft()
	client.ActingAs(&s.admin).PostJSON("/billing/invoices", map[string]any{"month": month}).AssertInvalid("month")
	client.ActingAs(&s.admin).PostJSON("/billing/invoices", map[string]any{"month": date.Today(client.Context())}).AssertInvalid("month")
	set(first, map[string]any{"status": "paid", "method": "Check", "paid_on": month}).AssertInvalid("rejection")
	set(first, map[string]any{"status": "sent"}).AssertValid()
	set(first, map[string]any{"status": "void"}).AssertInvalid("reason")
	set(first, map[string]any{"status": "void", "reason": "Wrong rate"}).AssertValid()

	second := draft()
	set(second, map[string]any{"status": "sent"}).AssertValid()
	client.ActingAs(&s.owner).Get("/").AssertPropMissing("slots.alerts.0")
	client.Travel(31 * day)
	client.ActingAs(&s.owner).Get(second).AssertProp("invoice.status", "overdue")
	client.ActingAs(&s.owner).Get("/").AssertProp("slots.alerts.0.props.title", "1 invoice is overdue")
	set(second, map[string]any{"status": "paid", "method": "Check", "paid_on": date.Today(client.Context()).AddDays(1)}).AssertInvalid("paid_on")
	set(second, map[string]any{"status": "paid", "method": "Check", "paid_on": date.Today(client.Context()), "reference": "1042"}).AssertValid()
	client.ActingAs(&s.owner).Get(second).AssertProp("invoice.status", "paid").AssertProp("reference", "1042")
	set(second, map[string]any{"status": "void", "reason": "Too late"}).AssertInvalid("rejection")
	client.ActingAs(&s.owner).Get("/billing/invoices").AssertProp("invoices.data.1.status", "void")

	comments := fmt.Sprintf("/records/billing.invoice/%s/comments", strings.TrimPrefix(second, "/billing/invoices/"))
	client.ActingAs(&s.owner).PostJSON(comments, map[string]string{"body": "Thanks"}).AssertValid()
	client.ActingAs(&s.outsider).PostJSON(comments, map[string]string{"body": "Hello"}).AssertNotFound()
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
