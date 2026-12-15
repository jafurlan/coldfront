// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"

	"coldfront.dev/core/models"

	"app/tests"
)

func TestTheSummaryPluginAddsACardAndAnAlert(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	soon := date.Today(client.Context()).AddDays(10)
	save(t, client, &models.Allocation{
		ProjectID: s.project.ID, RequesterID: s.owner.ID, ResourceType: "storage.resource", ResourceID: s.resource.ID,
		Status: models.Active, EndsOn: &soon, CustomFields: db.NewJSON(map[string]any{}),
	})

	client.ActingAs(&s.owner).Get(projectPath(s.project.ID)).AssertOK().
		AssertProp("slots.aside.0.component", "plugins/allocation-summary/Summary").
		AssertProp("slots.aside.0.props.counts.0.count", 1).
		AssertProp("slots.alerts.0.component", "ui/Notice")

	settings := map[string]any{"values": map[string]any{"expiring_days": "5", "alert_on_expiring": true}}
	client.ActingAs(&s.owner).PutJSON("/allocation-summary/settings", settings).AssertForbidden()
	client.ActingAs(&s.admin).PutJSON("/allocation-summary/settings", settings).AssertValid()
	client.ActingAs(&s.admin).Get("/allocation-summary/settings").AssertInertia("Plugins/Form").AssertProp("values.expiring_days", 5)
	client.ActingAs(&s.owner).Get(projectPath(s.project.ID)).AssertPropMissing("slots.alerts.0")

	settings["values"] = map[string]any{"expiring_days": "0"}
	client.ActingAs(&s.admin).PutJSON("/allocation-summary/settings", settings).AssertInvalid("values.expiring_days")
}
