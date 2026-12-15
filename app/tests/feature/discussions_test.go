// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/models"

	"app/tests"
)

func TestPeopleWhoSeeARecordCanCommentOnIt(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))
	path := fmt.Sprintf("/records/allocation/%d/comments", id)
	comment := map[string]string{"body": "Why this much?"}

	client.ActingAs(&s.outsider).PostJSON(path, comment).AssertNotFound()
	client.ActingAs(&s.admin).PostJSON("/records/user/1/comments", comment).AssertNotFound()
	client.ActingAs(&s.admin).PostJSON(path, map[string]string{"body": ""}).AssertInvalid("body")
	client.ActingAs(&s.admin).PostJSON(path, comment).AssertValid()
	client.ActingAs(&s.owner).Get(allocationPath(id)).
		AssertProp("discussion.comments.0.body", "Why this much?").
		AssertProp("discussion.comments.0.author", s.admin.Name).
		AssertProp("discussion.comments.0.can_delete", false)

	saved, err := model.Query[models.Comment]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	client.ActingAs(&s.owner).DeleteJSON(fmt.Sprintf("/comments/%d", saved.ID)).AssertNotFound()
	client.ActingAs(&s.admin).DeleteJSON(fmt.Sprintf("/comments/%d", saved.ID))
	client.AssertDatabaseEmpty("comments")
}

func TestOwnersTagTheirRecords(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	client.ActingAs(&s.owner).PostJSON("/tags", map[string]string{"name": "Deadline", "color": "red"}).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/tags", map[string]string{"name": "Deadline", "color": "red"}).AssertValid()
	tag := models.Tag{Name: "New group", Color: "blue"}
	save(t, client, &tag)
	path := fmt.Sprintf("/records/project/%d/tags", s.project.ID)

	client.ActingAs(&s.outsider).PutJSON(path, map[string]any{"tag_ids": []int64{tag.ID}}).AssertNotFound()
	client.ActingAs(&s.owner).PutJSON(path, map[string]any{"tag_ids": []int64{tag.ID}}).AssertValid()
	client.ActingAs(&s.owner).PutJSON(path, map[string]any{"tag_ids": []int64{tag.ID}}).AssertValid()
	client.AssertDatabaseHas("taggables", db.Values{"tag_id": tag.ID, "taggable_type": "project", "taggable_id": s.project.ID})
	client.ActingAs(&s.owner).Get(fmt.Sprintf("/projects?tag=%d", tag.ID)).AssertProp("projects.data.0.tags.0.name", "New group")
	client.ActingAs(&s.owner).Get("/projects?tag=999").AssertPropMissing("projects.data.0")

	client.ActingAs(&s.owner).PutJSON(path, map[string]any{}).AssertValid()
	client.AssertDatabaseEmpty("taggables")
	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "project", "action": "updated"})
}
