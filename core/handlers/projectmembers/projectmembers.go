// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package projectmembers

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/event"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/events"
	"coldfront.dev/core/models"
)

type newMember struct {
	Email string `json:"email"`
}

func (f *newMember) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Email, rule.Required, rule.Email))
}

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

	users, err := model.Query[models.User]().WhereEq("email", form.Email).Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if len(users) == 0 {
		return web.Invalid("email", "No user has that email address.")
	}
	if err := model.Load(r, &project, "members"); err != nil {
		return web.Fail(err)
	}
	for _, member := range project.Members {
		if member.ID == users[0].ID {
			return web.Invalid("email", "That user is already a member.")
		}
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := model.Attach(ctx, &project, "members", users[0].ID); err != nil {
			return err
		}

		return changed(ctx, project, nil, users[0].Email)
	})
	if err != nil {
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
	user, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		removed, err := model.Detach(ctx, &project, "members", user.ID)
		if err != nil || removed == 0 {
			return err
		}

		return changed(ctx, project, user.Email, nil)
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func changed(ctx context.Context, project models.Project, before, after any) error {
	if err := audit.Record(ctx, project, "updated", []model.Change{{Column: "member", Old: before, New: after}}); err != nil {
		return err
	}

	return event.Dispatch(ctx, events.ProjectMembersChanged{ProjectID: project.ID})
}
