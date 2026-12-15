// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package members changes who is in a project.
package members

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/mail"
	"go.laravel.com/model"
	"go.laravel.com/notification"
	"go.laravel.com/queue"
	"go.laravel.com/urls"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"
	"coldfront.dev/core/plugin"
)

const invitationDays = 14

func Includes(ctx context.Context, project *models.Project, user *models.User) (bool, error) {
	if project.OwnerID == user.ID {
		return true, nil
	}

	return model.Related[models.User](project, "members").WhereEq("id", user.ID).Exists(ctx)
}

// Add does nothing when the user is already in the project.
func Add(ctx context.Context, project *models.Project, user *models.User) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		included, err := Includes(ctx, project, user)
		if err != nil || included {
			return err
		}
		if err := model.Attach(ctx, project, "members", user.ID); err != nil {
			return err
		}

		return changed(ctx, project, nil, user.Email)
	})
}

func Remove(ctx context.Context, project *models.Project, user *models.User) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		removed, err := model.Detach(ctx, project, "members", user.ID)
		if err != nil || removed == 0 {
			return err
		}

		return changed(ctx, project, user.Email, nil)
	})
}

func changed(ctx context.Context, project *models.Project, before, after any) error {
	if err := audit.Record(ctx, *project, "updated", []model.Change{{Column: "member", Old: before, New: after}}); err != nil {
		return err
	}
	_, err := queue.Dispatch(ctx, allocations.SyncProject{ProjectID: project.ID})

	return err
}

// Invite emails a link to join the project. Inviting an address again sends a new link and extends the invitation.
func Invite(ctx context.Context, project *models.Project, inviter *models.User, email string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		invitation, _, err := model.UpdateOrCreate[models.ProjectInvitation](ctx,
			db.Values{"project_id": project.ID, "email": email},
			db.Values{"inviter_id": inviter.ID, "accepted_at": nil, "expires_at": date.Now(ctx).Add(invitationDays * 24 * time.Hour)},
		)
		if err != nil {
			return err
		}
		link, err := Link(ctx, &invitation)
		if err != nil {
			return err
		}

		return notification.Queue(ctx, notifications.ProjectInvited{
			Project: project.Name, Inviter: inviter.Name, URL: link, ExpiresOn: invitation.ExpiresAt.Format("January 2, 2006"),
		}, notification.Routes{"mail": mail.Addr(email, "")})
	})
}

func Link(ctx context.Context, invitation *models.ProjectInvitation) (string, error) {
	return urls.TemporarySignedRouteUntil(ctx, "invitations.show", invitation.ExpiresAt, "invitation", invitation.ID)
}

// Accept adds user to the project. Each invitation works once.
func Accept(ctx context.Context, id int64, user *models.User) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		invitation, err := model.Query[models.ProjectInvitation]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if invitation.AcceptedAt != nil || !date.Now(ctx).Before(invitation.ExpiresAt) {
			return plugin.Reject("This invitation is no longer valid.")
		}
		project, err := model.Find[models.Project](ctx, invitation.ProjectID)
		if err != nil {
			return err
		}
		if err := model.Update(ctx, &invitation, db.Values{"accepted_at": date.Now(ctx)}); err != nil {
			return err
		}

		return Add(ctx, &project, user)
	})
}
