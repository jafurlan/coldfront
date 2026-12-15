// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"fmt"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// RequestChange saves a change request for the new extension values, or returns an error made with plugin.Reject when the allocation can't change right now.
func RequestChange(ctx context.Context, change *models.ChangeRequest, values fields.Values) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		// The lock makes two requests for one allocation wait for each other, so only one can be open.
		allocation, err := model.Query[models.Allocation]().WhereEq("id", change.AllocationID).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if allocation.Status != models.Active {
			return plugin.Reject("Only an active allocation can change.")
		}
		open, err := OpenChange(ctx, allocation.ID)
		if err != nil {
			return err
		}
		if open != nil {
			return plugin.Reject("This allocation already has an open change request.")
		}

		extension := plugin.From(ctx).Extension(&allocation)
		definitions, err := extension.Fields(ctx, allocation.ResourceID)
		if err != nil {
			return err
		}
		current, err := extension.Values(ctx, &allocation)
		if err != nil {
			return err
		}
		changes := append(
			fields.Diff(
				[]fields.Field{{Name: "ends_on", Label: "End date", Type: fields.Date}},
				fields.Values{"ends_on": text(allocation.EndsOn)},
				fields.Values{"ends_on": text(change.EndsOn)},
			),
			fields.Diff(definitions, current, values)...,
		)
		if len(changes) == 0 {
			return plugin.Reject("Change the end date or at least one other value.")
		}

		change.Status = models.ChangeRequested
		change.Extension = db.NewJSON(map[string]any(values))
		change.Changes = db.NewJSON(changes)

		return model.Create(ctx, change)
	})
}

func text(day *date.Date) string {
	if day == nil {
		return ""
	}

	return day.String()
}

// OpenChange returns the allocation's change request that is waiting for a decision or being applied, or nil.
func OpenChange(ctx context.Context, allocationID int64) (*models.ChangeRequest, error) {
	changes, err := model.Query[models.ChangeRequest]().
		WhereEq("allocation_id", allocationID).
		WhereIn("status", []models.ChangeStatus{models.ChangeRequested, models.ChangeApproved}).
		With("requester").
		Limit(1).
		Get(ctx)
	if err != nil || len(changes) == 0 {
		return nil, err
	}

	return &changes[0], nil
}

// DecideChange approves or denies a change request. Approving one again starts its workflow again if the last run failed.
func DecideChange(ctx context.Context, id int64, to models.ChangeStatus) error {
	_, _, err := decideChange(ctx, id, to)

	return err
}

// decideChange reports false when the change request already had the status.
func decideChange(ctx context.Context, id int64, to models.ChangeStatus) (change models.ChangeRequest, changed bool, err error) {
	err = db.Transaction(ctx, func(ctx context.Context) error {
		change, err = model.Query[models.ChangeRequest]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		changed = change.Status != to
		if changed {
			if change.Status != models.ChangeRequested {
				return plugin.Reject(fmt.Sprintf("This change request is already %s.", change.Status))
			}
			if to == models.ChangeApproved {
				if err := save(ctx, change); err != nil {
					return err
				}
			}
			if err := model.Update(ctx, &change, db.Values{"status": to}); err != nil {
				return err
			}
		}

		if to == models.ChangeApproved {
			_, err = workflow.StartOnce(ctx, fmt.Sprintf("change_requests.%d.apply", id), ApplyChange{ChangeRequestID: id})
		}

		return err
	})

	return change, changed, err
}

// save writes the requested values to the allocation and its extension.
func save(ctx context.Context, change models.ChangeRequest) error {
	allocation, err := model.Query[models.Allocation]().WhereEq("id", change.AllocationID).LockForUpdate().First(ctx)
	if err != nil {
		return err
	}
	if allocation.Status != models.Active {
		return plugin.Reject(fmt.Sprintf("The allocation is %s, so it can't change.", allocation.Status))
	}
	resource, installed := plugin.From(ctx).Resource(allocation.ResourceType)
	if !installed {
		return plugin.Reject("The plugin for this resource isn't installed.")
	}

	definitions, err := resource.Extension.Fields(ctx, allocation.ResourceID)
	if err != nil {
		return err
	}
	// Validating again restores the types, because JSON numbers come back as float64, and catches choices that no longer exist.
	values, invalid, err := fields.Validate(ctx, "extension", definitions, change.Extension.V)
	if err != nil {
		return err
	}
	if len(invalid) > 0 {
		return plugin.Reject(invalid[0].Messages[0])
	}
	if err := resource.Extension.Update(ctx, &allocation, values); err != nil {
		return err
	}

	return model.Update(ctx, &allocation, db.Values{"ends_on": change.EndsOn})
}
