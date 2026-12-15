// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package users

import (
	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/accounts"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type filters struct {
	Q      string `json:"q"`
	Status string `json:"status"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
	query := model.Query[models.User]().OrderBy("name").OrderBy("id")
	if filter.Q != "" {
		pattern := "%" + filter.Q + "%"
		query = query.WhereGroup(func(q *model.Builder[models.User]) *model.Builder[models.User] {
			return q.WhereLike("name", pattern, false).OrWhereLike("username", pattern, false).OrWhereLike("email", pattern, false)
		})
	}
	switch filter.Status {
	case "active":
		query = query.WhereNull("deactivated_at")
	case "deactivated":
		query = query.WhereNotNull("deactivated_at")
	case "administrators":
		query = query.WhereEq("is_admin", true)
	}
	page, err := query.Paginate(r, r.Page(25))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Users/Index", inertia.Props{"users": page, "filters": filter})
}

type userForm struct {
	Name     string `json:"name"`
	Username string `json:"username" transform:"lowercase"`
	Email    string `json:"email" transform:"lowercase"`
	IsAdmin  bool   `json:"is_admin"`

	user models.User
}

func (f *userForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
		accounts.UnixName(&f.Username, model.Unique[models.User]().Ignore(f.user)),
		rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255), model.Unique[models.User]().IgnoreCase().Ignore(f.user)),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[userForm]()
	if err != nil {
		return web.Fail(err)
	}
	user := models.User{Name: form.Name, Username: form.Username, Email: form.Email, IsAdmin: form.IsAdmin}
	if err := accounts.Create(r, &user); err != nil {
		return web.Fail(err)
	}
	if err := accounts.Welcome(r, &user); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("users.edit", "user", &user)
}

func Edit(r *web.Request) *web.Response {
	user, err := plugin.Administered[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	projects, err := accounts.ProjectsOf(r, &user, "group")
	if err != nil {
		return web.Fail(err)
	}
	groups, err := model.Query[models.Group]().WhereRelationEq("users", "id", user.ID).OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Users/Edit", inertia.Props{"person": user, "projects": projects, "groups": groups})
}

func Update(r *web.Request) *web.Response {
	user, err := plugin.Administered[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	form := userForm{user: user}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}
	if user.ID == models.CurrentUser(r).ID && !form.IsAdmin {
		return web.Fail(plugin.Reject("Ask another administrator to make you an ordinary user."))
	}
	values := db.Values{"name": form.Name, "username": form.Username, "email": form.Email, "is_admin": form.IsAdmin}
	if err := accounts.Update(r, &user, values); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Deactivate(r *web.Request) *web.Response {
	user, err := plugin.Administered[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if user.ID == models.CurrentUser(r).ID {
		return web.Fail(plugin.Reject("Ask another administrator to deactivate your account."))
	}
	if err := accounts.Update(r, &user, db.Values{"deactivated_at": date.Now(r)}); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Reactivate(r *web.Request) *web.Response {
	user, err := plugin.Administered[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if err := accounts.Update(r, &user, db.Values{"deactivated_at": nil}); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func StorePasswordLink(r *web.Request) *web.Response {
	user, err := plugin.Administered[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	if user.DeactivatedAt != nil {
		return web.Fail(plugin.Reject("This account is deactivated, so a password wouldn't help."))
	}
	if err := auth.SendResetLink[models.User](r, user.Email); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
