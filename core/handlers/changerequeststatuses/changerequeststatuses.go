// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package changerequeststatuses

import (
	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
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

	if err := allocations.DecideChange(r, change.ID, form.Status); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
