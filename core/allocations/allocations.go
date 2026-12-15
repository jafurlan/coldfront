// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package allocations holds the operations on allocations that handlers and workflows share.
package allocations

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/tenants"
)

var transitions = map[models.Status][]models.Status{
	models.Requested: {models.Approved, models.Denied},
	models.Approved:  {models.Active},
	models.Active:    {models.Revoked, models.Expired},
}

// Request creates an allocation together with its plugin data.
func Request(ctx context.Context, allocation *models.Allocation, extension fields.Values) error {
	allocation.Status = models.Requested

	return db.Transaction(ctx, func(ctx context.Context) error {
		resource := tenants.Resource{Type: allocation.ResourceType, ID: allocation.ResourceID}
		if err := tenants.CheckRequest(ctx, allocation.ProjectID, resource); err != nil {
			return err
		}
		if err := model.Create(ctx, allocation); err != nil {
			return err
		}

		return plugin.From(ctx).Extension(allocation).Create(ctx, allocation, extension)
	})
}

// Transition changes an allocation's status, or returns an error made with plugin.Reject when the change isn't allowed. Repeating the current status starts its workflow again if the last run failed.
func Transition(ctx context.Context, id int64, to models.Status) error {
	_, _, err := transition(ctx, id, to)

	return err
}

// transition reports false when the allocation already had the status.
func transition(ctx context.Context, id int64, to models.Status) (allocation models.Allocation, changed bool, err error) {
	err = db.Transaction(ctx, func(ctx context.Context) error {
		allocation, err = model.Query[models.Allocation]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		changed = allocation.Status != to
		if changed {
			if err := move(ctx, &allocation, to); err != nil {
				return err
			}
		}

		// StartOnce does nothing while a run with the same name is unfinished.
		switch to {
		case models.Approved:
			_, err = workflow.StartOnce(ctx, fmt.Sprintf("allocations.%d.provision", id), Provision{AllocationID: id})
		case models.Revoked, models.Expired:
			_, err = workflow.StartOnce(ctx, fmt.Sprintf("allocations.%d.deprovision", id), Deprovision{AllocationID: id})
		}

		return err
	})

	return allocation, changed, err
}

func move(ctx context.Context, allocation *models.Allocation, to models.Status) error {
	if !slices.Contains(transitions[allocation.Status], to) {
		return plugin.Reject(fmt.Sprintf("An allocation that is %s can't become %s.", allocation.Status, to))
	}
	if err := plugin.From(ctx).Check(ctx, allocation, to); err != nil {
		return err
	}

	values := db.Values{"status": to}
	if to == models.Active {
		values["starts_on"] = date.Today(ctx)
	}

	return model.Update(ctx, allocation, values)
}

// LoadResources sets the Resource of each allocation whose resource type is installed. The others keep a nil Resource, because loading an unregistered morph type is an error.
func LoadResources(ctx context.Context, allocations []models.Allocation) error {
	registry := plugin.From(ctx)
	known := slices.DeleteFunc(slices.Clone(allocations), func(allocation models.Allocation) bool {
		_, installed := registry.Resource(allocation.ResourceType)

		return !installed
	})
	if err := model.LoadMany(ctx, known, "resource"); err != nil {
		return err
	}
	resources := map[int64]models.Resource{}
	for _, allocation := range known {
		resources[allocation.ID] = allocation.Resource
	}
	for i, allocation := range allocations {
		allocations[i].Resource = resources[allocation.ID]
	}

	return nil
}
