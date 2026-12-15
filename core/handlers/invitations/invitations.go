// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package invitations

import (
	"context"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/accounts"
	"coldfront.dev/core/members"
	"coldfront.dev/core/models"
)

// state is what the person who opened the link has to do next.
type state string

const (
	closed   state = "closed"
	accept   state = "accept"
	logIn    state = "log_in"
	register state = "register"
	// otherAccount means that someone else is logged in. Only the invited address may accept.
	otherAccount state = "other_account"
)

func find(r *web.Request) (models.ProjectInvitation, state, error) {
	invitation, err := model.FromRoute[models.ProjectInvitation](r, "invitation")
	if err != nil {
		return invitation, "", err
	}
	if err := model.Load(r, &invitation, "project", "inviter"); err != nil {
		return invitation, "", err
	}
	if invitation.AcceptedAt != nil || !date.Now(r).Before(invitation.ExpiresAt) {
		return invitation, closed, nil
	}
	if auth.Check(r) {
		if invited(r, &invitation) {
			return invitation, accept, nil
		}

		return invitation, otherAccount, nil
	}
	exists, err := model.Query[models.User]().WhereRaw("lower(email) = ?", invitation.Email).Exists(r)
	if exists {
		return invitation, logIn, err
	}

	return invitation, register, err
}

func invited(r *web.Request, invitation *models.ProjectInvitation) bool {
	return strings.EqualFold(models.CurrentUser(r).Email, invitation.Email)
}

// Show needs no login, because its URL is signed.
func Show(r *web.Request) *web.Response {
	invitation, next, err := find(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Invitation", inertia.Props{
		"invitation": invitation,
		"project":    invitation.Project.Name,
		"inviter":    invitation.Inviter.Name,
		"state":      next,
	})
}

// Resume sends a user who just logged in back to their invitation.
func Resume(r *web.Request) *web.Response {
	invitation, err := model.FromRoute[models.ProjectInvitation](r, "invitation")
	if err != nil {
		return web.Fail(err)
	}
	if !invited(r, &invitation) {
		return web.Fail(auth.DenyAsNotFound())
	}
	link, err := members.Link(r, &invitation)
	if err != nil {
		return web.Fail(err)
	}

	return web.Redirect(link)
}

type registration struct {
	Name                 string `json:"name"`
	Username             string `json:"username" transform:"lowercase"`
	Password             string `json:"password"`
	PasswordConfirmation string `json:"password_confirmation"`
}

func (f *registration) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
		accounts.UnixName(&f.Username, model.Unique[models.User]()),
		rule.Field(&f.Password, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
	)
}

// Accept creates an account first when the invited person has none.
func Accept(r *web.Request) *web.Response {
	invitation, next, err := find(r)
	if err != nil {
		return web.Fail(err)
	}
	switch next {
	case accept:
		err = members.Accept(r, invitation.ID, models.CurrentUser(r))
	case register:
		err = join(r, &invitation)
	default:
		return web.Back()
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("projects.show", "project", invitation.Project)
}

func join(r *web.Request, invitation *models.ProjectInvitation) error {
	form, err := r.Validate[registration]()
	if err != nil {
		return err
	}
	password, err := hash.Make(r, form.Password)
	if err != nil {
		return err
	}
	// The link came by email, so using it proves that the address is theirs.
	user := models.User{Name: form.Name, Username: form.Username, Email: invitation.Email, EmailVerifiedAt: new(date.Now(r)), Password: password}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := model.Create(ctx, &user); err != nil {
			return err
		}

		return members.Accept(ctx, invitation.ID, &user)
	})
	if err != nil {
		return err
	}

	return auth.Login(r, &user, false)
}

// Destroy cancels an invitation, so its link stops working.
func Destroy(r *web.Request) *web.Response {
	invitation, err := model.FromRoute[models.ProjectInvitation](r, "invitation")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &invitation, "project"); err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateProject(invitation.Project)); err != nil {
		return web.Fail(err)
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &invitation) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
