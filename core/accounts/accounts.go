// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package accounts creates and changes people's accounts.
package accounts

import (
	"context"
	"crypto/rand"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/mail"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"
)

// UnixName holds the rules for names of users and groups, which have to work on Linux systems too.
func UnixName(name *string, unique validation.Rule) validation.FieldRules {
	return rule.Field(name, rule.Required, rule.Max(32),
		// The pattern ignores case because Regex checks the text as it was typed, before a transform tag lowercases it.
		rule.Regex(`(?i)^[a-z][a-z0-9._-]*$`).Message("Start with a letter, and use only letters, digits, dots, dashes and underscores."),
		unique,
	)
}

// Create saves an account that nobody can log in to until its owner chooses a password. See Welcome.
func Create(ctx context.Context, user *models.User) error {
	password, err := hash.Make(ctx, rand.Text())
	if err != nil {
		return err
	}
	user.Password = password

	return db.Transaction(ctx, func(ctx context.Context) error { return model.Create(ctx, user) })
}

// Welcome emails a new user their username and a link to choose a password.
func Welcome(r *web.Request, user *models.User) error {
	return auth.SendResetLinkWith(r, user.Email, func(ctx context.Context, user *models.User, link string) error {
		return mail.To(user).Queue(ctx, notifications.Welcome{Name: user.Name, Username: user.Username, URL: link})
	})
}

// Update saves values, and passes a new username or a changed right to log in on to the systems that the user's projects use.
func Update(ctx context.Context, user *models.User, values db.Values) error {
	username, active := user.Username, user.DeactivatedAt == nil

	return db.Transaction(ctx, func(ctx context.Context) error {
		if err := model.Update(ctx, user, values); err != nil {
			return err
		}
		if user.Username == username && (user.DeactivatedAt == nil) == active {
			return nil
		}
		projects, err := ProjectsOf(ctx, user)
		if err != nil {
			return err
		}
		for _, project := range projects {
			if _, err := queue.Dispatch(ctx, allocations.SyncProject{ProjectID: project.ID}); err != nil {
				return err
			}
		}

		return nil
	})
}

func ProjectsOf(ctx context.Context, user *models.User, relations ...string) ([]models.Project, error) {
	return model.Query[models.Project]().
		WhereEq("owner_id", user.ID).
		OrWhereRelationEq("members", "id", user.ID).
		With(relations...).
		OrderBy("name").
		Get(ctx)
}
