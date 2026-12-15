// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"net/url"
	"slices"
	"testing"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/mailtest"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

func userPath(user *models.User) string { return fmt.Sprintf("/users/%d", user.ID) }

func TestANewUserChoosesTheirPassword(t *testing.T) {
	client := tests.New(t)
	sent := mailtest.New(client)
	s := populate(t, client)
	form := map[string]any{"name": "New Person", "username": "NPerson", "email": "New@Example.com"}

	client.ActingAs(&s.owner).Get("/users").AssertForbidden()
	client.ActingAs(&s.owner).PostJSON("/users", form).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/users", map[string]any{"name": "X", "username": "1 two", "email": s.owner.Email}).AssertInvalid("username", "email")
	client.ActingAs(&s.admin).PostJSON("/users", form).AssertValid()
	client.AssertDatabaseHas("users", db.Values{"username": "nperson", "email": "new@example.com", "is_admin": false})

	emails := sent.Queued[notifications.Welcome]()
	if len(emails) != 1 {
		t.Fatalf("%d welcome emails, want one", len(emails))
	}
	link, err := url.Parse(emails[0].Mailable.URL)
	if err != nil {
		t.Fatal(err)
	}
	client.Post("/logout", nil)
	client.Get(link.RequestURI()).AssertOK().AssertInertia("ResetPassword").AssertProp("valid", true)
	reset := map[string]string{
		"token": link.Path[len("/reset-password/"):], "email": "new@example.com", "password": "correct horse", "password_confirmation": "correct horse",
	}
	saved := client.PostJSON("/reset-password", reset).AssertValid()
	person, err := model.Query[models.User]().WhereEq("username", "nperson").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	saved.AssertAuthenticatedAs(&person)
	client.PostJSON("/reset-password", reset).AssertInvalid("email")

	entry, err := model.Query[models.AuditEntry]().WhereEq("subject_type", "user").WhereEq("subject_id", person.ID).WhereEq("action", "updated").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if change := entry.Changes.V["password"]; change != [2]any{"hidden", "hidden"} {
		t.Fatalf("the change log says about the password: %v", change)
	}
}

func TestADeactivatedUserLosesAccess(t *testing.T) {
	backend := &scheduler{accounts: map[string]slurm.Account{}}
	client := tests.NewWith(t, pluginsWith(storage.DemoClient{}, backend))
	s := populate(t, client)
	cluster := slurm.Cluster{Name: "glacier"}
	save(t, client, &cluster)
	request := s.request("")
	request["resource_type"], request["resource_id"] = "slurm.cluster", cluster.ID
	request["extension"] = map[string]any{"cpu_hours": "100"}
	id := s.submit(t, client, request)
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()
	users := func() []string { return backend.accounts[fmt.Sprintf("coldfront-%d", id)].Users }

	form := map[string]any{"name": s.owner.Name, "username": "renamed", "email": s.owner.Email}
	client.ActingAs(&s.admin).PutJSON(userPath(&s.owner), form).AssertValid()
	if !slices.Equal(users(), []string{"renamed"}) {
		t.Fatalf("users after a new username: %v", users())
	}

	client.ActingAs(&s.owner).Get("/").AssertOK()
	client.ActingAs(&s.owner).PostJSON(userPath(&s.outsider)+"/deactivation", nil).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON(userPath(&s.owner)+"/deactivation", nil).AssertValid()
	client.ActingAs(&s.admin).PutJSON(userPath(&s.owner), form).AssertValid()
	if len(users()) != 0 {
		t.Fatalf("users after deactivating: %v", users())
	}
	client.Post("/logout", nil)
	client.PostJSON("/login", map[string]string{"login": "renamed", "password": "password"}).AssertInvalid("login").AssertGuest()

	client.ActingAs(&s.admin).DeleteJSON(userPath(&s.owner) + "/deactivation").AssertValid()
	client.AssertDatabaseHas("users", db.Values{"id": s.owner.ID, "deactivated_at": nil})
	if !slices.Equal(users(), []string{"renamed"}) {
		t.Fatalf("users after activating again: %v", users())
	}
}

func TestDeactivatingEndsOpenSessions(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	client.PostJSON("/login", map[string]string{"login": user.Email, "password": "password"}).AssertAuthenticatedAs(&user)
	client.Get("/projects").AssertOK()

	if err := model.Update(client.Context(), &user, db.Values{"deactivated_at": date.Now(client.Context())}); err != nil {
		t.Fatal(err)
	}
	client.Get("/projects").AssertRedirect("/login")
}

func TestAdministratorsCannotLockThemselvesOut(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	form := map[string]any{"name": s.admin.Name, "username": s.admin.Username, "email": s.admin.Email, "is_admin": false}

	client.ActingAs(&s.admin).PutJSON(userPath(&s.admin), form).AssertInvalid("rejection")
	client.ActingAs(&s.admin).PostJSON(userPath(&s.admin)+"/deactivation", nil).AssertInvalid("rejection")
	client.AssertDatabaseHas("users", db.Values{"id": s.admin.ID, "is_admin": true, "deactivated_at": nil})
}

func TestAForgottenPasswordLinkDoesNotRevealAccounts(t *testing.T) {
	client := tests.New(t)
	sent := mailtest.New(client)
	user := client.Create(factories.User)

	client.PostJSON("/forgot-password", map[string]string{"email": "nobody@example.com"}).AssertValid()
	if count := len(sent.QueuedEmails()); count != 0 {
		t.Fatalf("%d emails to an unknown address", count)
	}
	client.PostJSON("/forgot-password", map[string]string{"email": user.Email}).AssertValid()
	if count := len(sent.QueuedEmails()); count != 1 {
		t.Fatalf("%d emails to a user, want one", count)
	}
}

func TestAdministratorsFindUsersAndEmailThemALink(t *testing.T) {
	client := tests.New(t)
	sent := mailtest.New(client)
	s := populate(t, client)
	if err := model.Update(client.Context(), &s.owner, db.Values{"username": "floe", "name": "Ice Person", "email": "ice@example.com"}); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&s.admin).Get("/users?q=+FLO+").AssertProp("users.data.0.username", "floe").AssertProp("users.total", 1)
	client.ActingAs(&s.admin).Get("/users?q=FLO&status=administrators").AssertProp("users.total", 0)
	client.ActingAs(&s.owner).PostJSON(userPath(&s.owner)+"/password-link", nil).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON(userPath(&s.owner)+"/password-link", nil).AssertValid()
	if count := len(sent.Queued[auth.ResetPasswordEmail]()); count != 1 {
		t.Fatalf("%d password links, want one", count)
	}
}

func TestAGroupIncludesThePeopleOfItsProjects(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	client.ActingAs(&s.owner).PostJSON("/groups", map[string]string{"name": "ice"}).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/groups", map[string]string{"name": "ice"}).AssertValid()
	group, err := model.Query[models.Group]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	path := fmt.Sprintf("/groups/%d", group.ID)
	project := map[string]any{"name": s.project.Name, "group_id": group.ID, "custom_fields": map[string]any{}}

	client.ActingAs(&s.owner).PutJSON(projectPath(s.project.ID), project).AssertValid()
	client.AssertDatabaseHas("projects", db.Values{"id": s.project.ID, "group_id": nil})
	client.ActingAs(&s.admin).PutJSON(projectPath(s.project.ID), project).AssertValid()
	client.ActingAs(&s.admin).PostJSON(path+"/users", map[string]string{"login": "nobody"}).AssertInvalid("login")
	client.ActingAs(&s.admin).PostJSON(path+"/users", map[string]string{"login": s.outsider.Username}).AssertValid()
	client.ActingAs(&s.admin).PostJSON(path+"/users", map[string]string{"login": s.outsider.Email}).AssertInvalid("login")

	client.ActingAs(&s.admin).Get(path).AssertOK().
		AssertProp("people.0.username", s.outsider.Username).AssertProp("people.0.direct", true).
		AssertProp("people.1.username", s.owner.Username).AssertProp("people.1.direct", false).
		AssertProp("people.1.projects.0", s.project.Name)
	client.ActingAs(&s.owner).Get(projectPath(s.project.ID)).AssertProp("project.group.name", "ice")

	client.ActingAs(&s.admin).DeleteJSON(path).AssertInvalid("rejection")
	project["group_id"] = nil
	client.ActingAs(&s.admin).PutJSON(projectPath(s.project.ID), project).AssertValid()
	client.ActingAs(&s.admin).DeleteJSON(path)
	client.AssertDatabaseEmpty("groups").AssertDatabaseEmpty("group_users")
}
