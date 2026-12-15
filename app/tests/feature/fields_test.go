// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"

	"go.laravel.com/db"

	"app/tests"
)

func TestCustomAndPluginFieldErrorsAreReportedTogether(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	field := costCenter()
	save(t, client, &field)
	request := s.request("plenty")
	request["justification"] = ""

	client.ActingAs(&s.owner).PostJSON("/allocations", request).
		AssertInvalid("justification", "custom_fields.cost_center").
		AssertInvalidMessage("extension.hard_limit_bytes", "must be a size")
	client.ActingAs(&s.owner).PostJSON("/allocations", s.request("1 MB")).AssertInvalid("extension.hard_limit_bytes")

	client.AssertDatabaseEmpty("allocations").AssertDatabaseEmpty("storage_quotas")
}

func TestAllocationsFilterOnACustomField(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	field := costCenter()
	save(t, client, &field)
	var ids []int64
	for _, value := range []string{"CC-1", "CC-2"} {
		request := s.request("1 TB")
		request["custom_fields"] = map[string]any{"cost_center": value, "unknown": "dropped"}
		ids = append(ids, s.submit(t, client, request))
	}

	client.ActingAs(&s.owner).Get("/allocations?field=cost_center&value=CC-2").AssertOK().
		AssertProp("allocations.data.0.id", ids[1]).
		AssertPropMissing("allocations.data.1")
	client.ActingAs(&s.owner).Get(allocationPath(ids[0])).
		AssertProp("details.1", map[string]string{"label": "Cost center", "value": "CC-1"}).
		AssertPropMissing("allocation.custom_fields.unknown")
}

func TestAdministratorsDefineCustomFields(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	field := map[string]any{"subject": "project", "name": "grant", "label": "Grant", "type": "text", "required": false, "options": []string{}}

	client.ActingAs(&s.owner).PostJSON("/custom-fields", field).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/custom-fields", field).AssertValid()
	client.ActingAs(&s.admin).PostJSON("/custom-fields", field).AssertInvalid("name")

	field["subject"], field["type"] = "allocation", "select"
	client.ActingAs(&s.admin).PostJSON("/custom-fields", field).AssertInvalid("options")
	field["name"] = "a->b"
	client.ActingAs(&s.admin).PostJSON("/custom-fields", field).AssertInvalid("name")

	client.AssertDatabaseCount("custom_fields", 1).
		AssertDatabaseHas("audit_entries", db.Values{"subject_type": "custom_field", "user_id": s.admin.ID})
}
