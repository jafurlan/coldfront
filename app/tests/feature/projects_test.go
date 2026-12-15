// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"context"
	"errors"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"

	"app/tests"
)

func TestProjectsAreHiddenFromOutsiders(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	client.Get("/projects").AssertRedirect("/login")
	client.ActingAs(&s.outsider).Get(projectPath(s.project.ID)).AssertNotFound()
	client.ActingAs(&s.outsider).Get(allocationPath(id)).AssertNotFound()
	client.ActingAs(&s.outsider).Get("/projects").AssertPropMissing("projects.data.0")
	client.ActingAs(&s.outsider).Get("/allocations").AssertPropMissing("allocations.data.0")
	client.ActingAs(&s.outsider).PostJSON("/allocations", s.request("1 TB")).AssertNotFound()

	client.ActingAs(&s.owner).PostJSON(projectPath(s.project.ID)+"/members", map[string]string{"email": s.outsider.Email}).AssertValid()
	client.ActingAs(&s.outsider).Get(projectPath(s.project.ID)).AssertOK().AssertProp("canUpdate", false)
	client.ActingAs(&s.outsider).PutJSON(projectPath(s.project.ID), map[string]any{"name": "Taken"}).AssertForbidden()
}

func TestARolledBackWriteLeavesNoAuditEntry(t *testing.T) {
	client := tests.New(t)
	owner := client.Create(factories.User)
	stop := errors.New("stop")

	err := db.Transaction(client.Context(), func(ctx context.Context) error {
		project := models.Project{OwnerID: owner.ID, Name: "Never saved", CustomFields: db.NewJSON(map[string]any{})}
		if err := model.Create(ctx, &project); err != nil {
			return err
		}
		if count, err := model.Query[models.AuditEntry]().WhereEq("subject_type", "project").Count(ctx); err != nil || count != 1 {
			t.Errorf("audit entries inside the transaction: %d, %v, want 1", count, err)
		}

		return stop
	})

	if !errors.Is(err, stop) {
		t.Fatal(err)
	}
	client.AssertDatabaseEmpty("projects").AssertDatabaseMissing("audit_entries", db.Values{"subject_type": "project"})
}
