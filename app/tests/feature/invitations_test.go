// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"net/url"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/notificationtest"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/members"
	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"

	"app/tests"
)

func (s site) invite(t *testing.T, client *laraveltest.Client, email string) (models.ProjectInvitation, string) {
	t.Helper()
	client.ActingAs(&s.owner).PostJSON(projectPath(s.project.ID)+"/members", map[string]string{"email": email}).AssertValid()
	invitation, err := model.Query[models.ProjectInvitation]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	link, err := members.Link(client.Context(), &invitation)
	if err != nil {
		t.Fatal(err)
	}

	return invitation, link
}

func TestANewPersonJoinsThroughAnInvitation(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
	s := populate(t, client)
	invitation, link := s.invite(t, client, "New@Example.com")
	sent.AssertSentTimes[notifications.ProjectInvited](1)
	client.ActingAs(&s.owner).Get(projectPath(s.project.ID)).AssertProp("invitations.0.email", "new@example.com")

	client.Get(fmt.Sprintf("/invitations/%d", invitation.ID)).AssertForbidden()
	client.Get(link).AssertOK().AssertProp("state", "register")
	client.PostJSON(link, map[string]string{"name": "New Person", "username": s.owner.Username, "password": "short"}).AssertInvalid("username", "password")
	client.Post(link, url.Values{
		"name": {"New Person"}, "username": {"NewPerson"}, "password": {"correct horse"}, "password_confirmation": {"correct horse"},
	}).AssertRedirect(projectPath(s.project.ID))

	person, err := model.Query[models.User]().WhereEq("username", "newperson").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("project_users", db.Values{"project_id": s.project.ID, "user_id": person.ID})
	client.ActingAs(&person).Get(projectPath(s.project.ID)).AssertOK().AssertProp("invitations", []any{})
	client.ActingAs(&person).Get(link).AssertProp("state", "closed")
}

func TestOnlyTheInvitedAddressMayAccept(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	invitation, link := s.invite(t, client, "new@example.com")
	resume := fmt.Sprintf("/invitations/%d/resume", invitation.ID)

	client.ActingAs(&s.outsider).Get(link).AssertProp("state", "other_account")
	client.ActingAs(&s.outsider).PostJSON(link, nil)
	client.ActingAs(&s.outsider).Get(resume).AssertNotFound()
	client.AssertDatabaseEmpty("project_users")

	person := client.Create(factories.User, func(user *models.User) { user.Email = "new@example.com" })
	client.Get(link).AssertProp("state", "log_in")
	client.Get(resume).AssertRedirect("/login")
	client.ActingAs(&person).Post(link, nil).AssertRedirect(projectPath(s.project.ID))
	client.AssertDatabaseCount("project_users", 1)
}

func TestInvitationsRunOutAndCanBeCancelled(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	_, link := s.invite(t, client, "new@example.com")

	client.Travel(15 * day)
	client.Get(link).AssertForbidden()
	invitation, link := s.invite(t, client, "new@example.com")
	client.AssertDatabaseCount("project_invitations", 1)
	client.Get(link).AssertOK()

	path := fmt.Sprintf("/invitations/%d", invitation.ID)
	client.ActingAs(&s.outsider).DeleteJSON(path).AssertNotFound()
	client.ActingAs(&s.owner).DeleteJSON(path)
	client.Get(link).AssertNotFound()
}
