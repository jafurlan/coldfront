// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package groups

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/accounts"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type row struct {
	models.Group
	People int `json:"people"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	groups, err := model.Query[models.Group]().With("users", "projects.owner", "projects.members").OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	rows := make([]row, len(groups))
	for i, group := range groups {
		rows[i] = row{group, len(people(group))}
	}

	return inertia.Render("Groups/Index", inertia.Props{"groups": rows})
}

type person struct {
	models.User
	// Direct is false for people who belong to the group only because of a project.
	Direct   bool     `json:"direct"`
	Projects []string `json:"projects"`
}

// people expects the group's users, and its projects with their owners and members, to be loaded.
func people(group models.Group) []person {
	list := []person{}
	index := map[int64]int{}
	add := func(user models.User) *person {
		if _, ok := index[user.ID]; !ok {
			index[user.ID] = len(list)
			list = append(list, person{User: user, Projects: []string{}})
		}

		return &list[index[user.ID]]
	}
	for _, user := range group.Users {
		add(user).Direct = true
	}
	for _, project := range group.Projects {
		for _, user := range append([]models.User{*project.Owner}, project.Members...) {
			entry := add(user)
			entry.Projects = append(entry.Projects, project.Name)
		}
	}

	return list
}

type newGroup struct {
	Name        string  `json:"name" transform:"lowercase"`
	Description *string `json:"description"`
}

func (f *newGroup) Rules() validation.Rules {
	return validation.For(f,
		accounts.UnixName(&f.Name, model.Unique[models.Group]()),
		rule.Field(&f.Description, rule.Max(200)),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newGroup]()
	if err != nil {
		return web.Fail(err)
	}
	group := models.Group{Name: form.Name, Description: form.Description}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &group) }); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("groups.show", "group", &group)
}

func Show(r *web.Request) *web.Response {
	group, err := plugin.Administered[models.Group](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &group, "users", "projects.owner", "projects.members"); err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Groups/Show", inertia.Props{"group": group, "people": people(group)})
}

func Destroy(r *web.Request) *web.Response {
	group, err := plugin.Administered[models.Group](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	used, err := model.Query[models.Project]().WhereEq("group_id", group.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if used {
		return web.Fail(plugin.Reject("Choose another group for this group's projects first."))
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &group) }); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("groups.index")
}

type newUser struct {
	Login string `json:"login"`
}

func (f *newUser) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Login, rule.Required).Label("username or email"))
}

func StoreUser(r *web.Request) *web.Response {
	group, err := plugin.Administered[models.Group](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newUser]()
	if err != nil {
		return web.Fail(err)
	}
	user, err := models.Users{}.FindForLogin(r, form.Login)
	if err != nil {
		return web.Fail(err)
	}
	if user == nil {
		return web.Invalid("login", "No active user has that username or email address.")
	}
	included, err := model.Related[models.User](&group, "users").WhereEq("id", user.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if included {
		return web.Invalid("login", "That user is already in this group.")
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := model.Attach(ctx, &group, "users", user.ID); err != nil {
			return err
		}

		return audit.Record(ctx, group, "updated", []model.Change{{Column: "user", New: user.Username}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func DestroyUser(r *web.Request) *web.Response {
	group, err := plugin.Administered[models.Group](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		removed, err := model.Detach(ctx, &group, "users", user.ID)
		if err != nil || removed == 0 {
			return err
		}

		return audit.Record(ctx, group, "updated", []model.Change{{Column: "user", Old: user.Username}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
