// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/plugins/billing"

	"app/tests"
)

func TestTheDemoDataShowsEveryFeature(t *testing.T) {
	client := tests.New(t)
	client.Seed("demo")
	admin, err := model.Query[models.User]().WhereEq("email", "admin@example.com").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	for _, status := range []models.Status{models.Requested, models.Active, models.Denied, models.Revoked, models.Expired} {
		client.ActingAs(&admin).Get(fmt.Sprintf("/allocations?status=%s", status)).AssertOK().AssertProp("allocations.data.0.status", string(status))
	}
	for _, status := range []models.ChangeStatus{models.ChangeRequested, models.ChangeApplied, models.ChangeDenied} {
		client.ActingAs(&admin).Get(fmt.Sprintf("/change-requests?status=%s", status)).AssertOK().AssertProp("changeRequests.data.0.status", string(status))
	}
	for status, shown := range map[billing.Status]string{billing.Draft: "draft", billing.Sent: "overdue", billing.Paid: "paid"} {
		client.ActingAs(&admin).Get(fmt.Sprintf("/billing/invoices?status=%s", status)).AssertOK().AssertProp("invoices.data.0.status", shown)
	}
	for _, page := range []string{"/users", "/groups", "/catalog", "/tenants", "/tags", "/billing/reductions", "/research/publications", "/research/awards"} {
		client.ActingAs(&admin).Get(page).AssertOK()
	}
	dashboard := client.ActingAs(&admin).Get("/").LoadDeferredProps()
	for i, title := range []string{
		"Allocations requested", "Allocations by status", "Active allocations by resource", "Projects by field of science",
		"CPU hours used", "Charges billed", "Publications", "Funding awarded",
	} {
		dashboard.AssertProp(fmt.Sprintf("charts.%d.title", i), title)
	}
	client.AssertDatabaseCount("project_invitations", 1).AssertDatabaseCount("comments", 5)
	all, err := model.Query[models.Allocation]().Get(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	for _, allocation := range all {
		client.ActingAs(&admin).Get(allocationPath(allocation.ID)).AssertOK()
	}
}
