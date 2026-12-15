// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
)

// Administered loads the model named by a route parameter for an administrator. The error is ready for web.Fail.
func Administered[T any](r *web.Request, param string) (T, error) {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		var none T

		return none, err
	}

	return model.FromRoute[T](r, param)
}

// DeleteResource deletes a resource and its reservation, or returns an error made with Reject when an allocation refers to it. Even a closed allocation does, because its page names the resource.
func DeleteResource[T models.Resource](ctx context.Context, resource *T) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		used, err := model.Query[models.Allocation]().WhereBelongsTo("resource", resource).Exists(ctx)
		if err != nil {
			return err
		}
		if used {
			return Reject((*resource).ResourceName() + " has allocations, so it can't be deleted. Closed ones count too, because their history names it.")
		}
		reservations, err := model.Query[models.ResourceTenant]().WhereBelongsTo("resource", resource).Get(ctx)
		if err != nil {
			return err
		}
		for _, reservation := range reservations {
			if err := model.Delete(ctx, &reservation); err != nil {
				return err
			}
		}

		return model.Delete(ctx, resource)
	})
}
