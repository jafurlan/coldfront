// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package projectmembers

import (
	"errors"
	"fmt"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/rate"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/members"
	"coldfront.dev/core/models"
)

type newMember struct {
	Email string `json:"email"`
}

func (f *newMember) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Email, rule.Required, rule.Email, rule.Max(255)))
}

// Store adds a user, or invites someone who has no account.
func Store(r *web.Request) *web.Response {
	project, err := model.FromRoute[models.Project](r, "project")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateProject(&project)); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newMember]()
	if err != nil {
		return web.Fail(err)
	}

	email := strings.ToLower(form.Email)
	user, err := model.Query[models.User]().WhereRaw("lower(email) = ?", email).First(r)
	if db.IsNotFound(err) {
		return invite(r, &project, email)
	}
	if err != nil {
		return web.Fail(err)
	}
	included, err := members.Includes(r, &project, &user)
	if err != nil {
		return web.Fail(err)
	}
	if included {
		return web.Invalid("email", "That user is already in this project.")
	}
	if err := members.Add(r, &project, &user); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func invite(r *web.Request, project *models.Project, email string) *web.Response {
	inviter := models.CurrentUser(r)
	limit, key := rate.PerHour(20), fmt.Sprintf("invitations:%d", inviter.ID)
	if _, err := rate.Check(r, key, limit); err != nil {
		if tooMany, ok := errors.AsType[*rate.TooManyAttemptsError](err); ok {
			return web.Fail(tooMany.On("email", "You sent many invitations. Please try again later."))
		}

		return web.Fail(err)
	}
	if err := rate.Hit(r, key, limit); err != nil {
		return web.Fail(err)
	}
	if err := members.Invite(r, project, inviter, email); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	project, err := model.FromRoute[models.Project](r, "project")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateProject(&project)); err != nil {
		return web.Fail(err)
	}
	user, err := model.FromRoute[models.User](r, "member")
	if err != nil {
		return web.Fail(err)
	}
	if err := members.Remove(r, &project, &user); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
