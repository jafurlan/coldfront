// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"

	"app/tests"
)

func TestManagersSeeTheProjectsOfTheirTenantAndBelow(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	college := models.Tenant{Name: "Arts and Sciences"}
	save(t, client, &college)
	biology := models.Tenant{Name: "Biology", ParentID: &college.ID}
	save(t, client, &biology)
	physics := models.Tenant{Name: "Physics", ParentID: &college.ID}
	save(t, client, &physics)
	id := s.submit(t, client, s.request("1 TB"))

	form := map[string]any{"name": s.project.Name, "tenant_id": biology.ID, "custom_fields": map[string]any{}}
	client.ActingAs(&s.owner).PutJSON(projectPath(s.project.ID), form).AssertValid()
	client.AssertDatabaseHas("projects", db.Values{"id": s.project.ID, "tenant_id": nil})
	client.ActingAs(&s.admin).PutJSON(projectPath(s.project.ID), form).AssertValid()
	client.AssertDatabaseHas("projects", db.Values{"id": s.project.ID, "tenant_id": biology.ID})

	managers := func(tenant models.Tenant) string { return fmt.Sprintf("/tenants/%d/managers", tenant.ID) }
	client.ActingAs(&s.outsider).PostJSON(managers(college), map[string]string{"email": s.outsider.Email}).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON(managers(physics), map[string]string{"email": s.outsider.Email}).AssertValid()
	client.ActingAs(&s.outsider).Get(projectPath(s.project.ID)).AssertNotFound()

	client.ActingAs(&s.admin).PostJSON(managers(college), map[string]string{"email": s.outsider.Email}).AssertValid()
	client.ActingAs(&s.outsider).Get(projectPath(s.project.ID)).AssertOK().
		AssertProp("canUpdate", false).
		AssertProp("tenant", "Arts and Sciences / Biology")
	client.ActingAs(&s.outsider).Get(allocationPath(id)).AssertOK()
	client.ActingAs(&s.outsider).Get("/allocations").AssertProp("allocations.data.0.id", id)
	client.ActingAs(&s.outsider).PutJSON(projectPath(s.project.ID), form).AssertForbidden()

	client.ActingAs(&s.admin).Get(fmt.Sprintf("/projects?tenant=%d", college.ID)).AssertProp("projects.data.0.id", s.project.ID)
	client.ActingAs(&s.admin).Get(fmt.Sprintf("/projects?tenant=%d", physics.ID)).AssertPropMissing("projects.data.0")
}

func TestATenantCannotBeBelowItselfOrDeletedWhileInUse(t *testing.T) {
	client := tests.New(t)
	admin := client.Create(factories.User, factories.Admin)
	college := models.Tenant{Name: "Arts and Sciences"}
	save(t, client, &college)
	biology := models.Tenant{Name: "Biology", ParentID: &college.ID}
	save(t, client, &biology)
	path := fmt.Sprintf("/tenants/%d", college.ID)

	client.ActingAs(&admin).PutJSON(path, map[string]any{"name": "Loop", "parent_id": biology.ID}).AssertInvalid("parent_id")
	client.ActingAs(&admin).DeleteJSON(path).AssertInvalid("rejection")
	client.ActingAs(&admin).DeleteJSON(fmt.Sprintf("/tenants/%d", biology.ID))
	client.ActingAs(&admin).DeleteJSON(path)
	client.AssertDatabaseEmpty("tenants")
}

func TestAReservedResourceIsOnlyForItsTenant(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	college := models.Tenant{Name: "Arts and Sciences"}
	save(t, client, &college)
	biology := models.Tenant{Name: "Biology", ParentID: &college.ID}
	save(t, client, &biology)
	path := fmt.Sprintf("/resources/storage.resource/%d/tenant", s.resource.ID)

	client.ActingAs(&s.owner).PutJSON(path, map[string]any{"tenant_id": college.ID}).AssertForbidden()
	client.ActingAs(&s.admin).PutJSON(path, map[string]any{"tenant_id": college.ID}).AssertValid()
	client.ActingAs(&s.owner).PostJSON("/allocations", s.request("1 TB")).AssertInvalid("resource_id")
	client.AssertDatabaseEmpty("allocations")

	if err := model.Update(client.Context(), &s.project, db.Values{"tenant_id": biology.ID}); err != nil {
		t.Fatal(err)
	}
	s.submit(t, client, s.request("1 TB"))

	client.ActingAs(&s.admin).PutJSON(path, map[string]any{"tenant_id": nil}).AssertValid()
	client.AssertDatabaseEmpty("resource_tenants")
}
