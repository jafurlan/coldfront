// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package changerequeststatuses

import (
	"errors"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type statusForm struct {
	Status models.ChangeStatus `json:"status"`
}

func (f *statusForm) Rules() validation.Rules {
	return validation.For(f,
		// Applied is missing because only the workflow sets it.
		rule.Field(&f.Status, rule.Required, rule.In(models.ChangeApproved, models.ChangeDenied)),
	)
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	change, err := model.FromRoute[models.ChangeRequest](r, "change")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[statusForm]()
	if err != nil {
		return web.Fail(err)
	}

	switch {
	case form.Status == models.ChangeDenied:
		err = allocations.DenyChange(r, change.ID)
	case change.Status == models.ChangeApproved:
		// Approving again retries a change whose workflow failed.
		err = allocations.StartApplying(r, change.ID)
	default:
		err = allocations.ApproveChange(r, change.ID)
	}
	if rejection, ok := errors.AsType[plugin.Rejection](err); ok {
		return web.Invalid("status", rejection.Reason)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
