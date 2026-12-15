// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocationstatuses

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
	Status  models.Status `json:"status"`
	Comment string        `json:"comment"`
}

func (f *statusForm) Rules() validation.Rules {
	return validation.For(f,
		// Active is missing because only the provisioning workflow sets it.
		rule.Field(&f.Status, rule.Required, rule.In(models.Approved, models.Denied, models.Revoked)),
		rule.Field(&f.Comment, rule.Max(5000)),
	)
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	allocation, err := model.FromRoute[models.Allocation](r, "allocation")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[statusForm]()
	if err != nil {
		return web.Fail(err)
	}

	if err := allocations.Review(r, models.CurrentUser(r), allocation.ID, form.Status, form.Comment); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
