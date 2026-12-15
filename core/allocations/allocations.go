// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package allocations holds the operations on allocations that handlers and workflows share.
package allocations

import (
	"context"
	"fmt"
	"slices"
	"strconv"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

var transitions = map[models.Status][]models.Status{
	models.Requested: {models.Approved, models.Denied},
	models.Approved:  {models.Active},
	models.Active:    {models.Revoked},
}

// Request creates an allocation together with its plugin data.
func Request(ctx context.Context, allocation *models.Allocation, extension fields.Values) error {
	allocation.Status = models.Requested

	return db.Transaction(ctx, func(ctx context.Context) error {
		if err := model.Create(ctx, allocation); err != nil {
			return err
		}
		if ext := plugin.From(ctx).Extension(allocation); ext != nil {
			return ext.Create(ctx, allocation, extension)
		}

		return nil
	})
}

// Transition changes an allocation's status, or returns a plugin.Rejection when the change isn't allowed. It does nothing when the allocation already has the status.
func Transition(ctx context.Context, id int64, to models.Status) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		allocation, err := model.Query[models.Allocation]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if allocation.Status == to {
			return nil
		}
		if !slices.Contains(transitions[allocation.Status], to) {
			return plugin.Reject(fmt.Sprintf("An allocation that is %s can't become %s.", allocation.Status, to))
		}
		if err := plugin.From(ctx).Check(ctx, &allocation, to); err != nil {
			return err
		}

		values := db.Values{"status": to}
		if to == models.Active {
			values["starts_on"] = date.Today(ctx)
		}
		if err := model.Update(ctx, &allocation, values); err != nil {
			return err
		}

		switch to {
		case models.Approved:
			return StartProvisioning(ctx, id)
		case models.Revoked:
			_, err := workflow.StartOnce(ctx, fmt.Sprintf("allocations.%d.deprovision", id), Deprovision{AllocationID: id})

			return err
		default:
			return nil
		}
	})
}

// LoadResources sets the Resource of each allocation whose resource type is installed. The others keep a nil Resource, because loading an unregistered morph type is an error.
func LoadResources(ctx context.Context, allocations []models.Allocation) error {
	registry := plugin.From(ctx)
	var known []models.Allocation
	var positions []int
	for i, allocation := range allocations {
		if _, ok := registry.Resource(allocation.ResourceType); ok {
			known = append(known, allocation)
			positions = append(positions, i)
		}
	}
	if len(known) == 0 {
		return nil
	}
	if err := model.LoadMany(ctx, known, "resource"); err != nil {
		return err
	}
	for i, position := range positions {
		allocations[position].Resource = known[i].Resource
	}

	return nil
}

// Offers reports whether users may request the resource.
func Offers(ctx context.Context, resource plugin.ResourceType, id int64) (bool, error) {
	options, err := resource.Options(ctx)
	if err != nil {
		return false, err
	}

	return slices.ContainsFunc(options, func(option fields.Option) bool {
		return option.Value == strconv.FormatInt(id, 10)
	}), nil
}
