// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package provisionings

import (
	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
)

// Store tries again to provision an allocation whose workflow failed.
func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	allocation, err := model.FromRoute[models.Allocation](r, "allocation")
	if err != nil {
		return web.Fail(err)
	}
	if allocation.Status != models.Approved {
		return web.Invalid("status", "Only an approved allocation can be provisioned.")
	}
	if err := allocations.StartProvisioning(r, allocation.ID); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
