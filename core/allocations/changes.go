// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"fmt"
	"maps"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// RequestChange saves a change request, or returns a plugin.Rejection when the allocation can't change right now.
func RequestChange(ctx context.Context, change *models.ChangeRequest) error {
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

		previous := fields.Values{}
		if extension := plugin.From(ctx).Extension(&allocation); extension != nil {
			if previous, err = extension.Values(ctx, &allocation); err != nil {
				return err
			}
		}
		if sameDate(change.EndsOn, allocation.EndsOn) && maps.Equal(previous, fields.Values(change.Extension.V)) {
			return plugin.Reject("Change the end date or at least one other value.")
		}

		change.Status = models.ChangeRequested
		change.PreviousEndsOn = allocation.EndsOn
		change.PreviousExtension = db.NewJSON(map[string]any(previous))

		return model.Create(ctx, change)
	})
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

// ApproveChange updates the allocation and starts the workflow that passes the change on to the backing system.
func ApproveChange(ctx context.Context, id int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		change, err := lockRequested(ctx, id)
		if err != nil {
			return err
		}
		allocation, err := model.Query[models.Allocation]().WhereEq("id", change.AllocationID).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if allocation.Status != models.Active {
			return plugin.Reject(fmt.Sprintf("The allocation is %s, so it can't change.", allocation.Status))
		}
		registry := plugin.From(ctx)
		if _, ok := registry.Resource(allocation.ResourceType); !ok {
			return plugin.Reject("The plugin for this resource isn't installed.")
		}

		if extension := registry.Extension(&allocation); extension != nil {
			values, err := stored(ctx, extension, change.Extension.V)
			if err != nil {
				return err
			}
			if err := extension.Update(ctx, &allocation, values); err != nil {
				return err
			}
		}
		if !sameDate(change.EndsOn, allocation.EndsOn) {
			if err := model.Update(ctx, &allocation, db.Values{"ends_on": change.EndsOn}); err != nil {
				return err
			}
		}
		if err := model.Update(ctx, &change, db.Values{"status": models.ChangeApproved}); err != nil {
			return err
		}

		return StartApplying(ctx, id)
	})
}

func DenyChange(ctx context.Context, id int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		change, err := lockRequested(ctx, id)
		if err != nil {
			return err
		}

		return model.Update(ctx, &change, db.Values{"status": models.ChangeDenied})
	})
}

func lockRequested(ctx context.Context, id int64) (models.ChangeRequest, error) {
	change, err := model.Query[models.ChangeRequest]().WhereEq("id", id).LockForUpdate().First(ctx)
	if err == nil && change.Status != models.ChangeRequested {
		err = plugin.Reject(fmt.Sprintf("This change request is already %s.", change.Status))
	}

	return change, err
}

// stored validates values again, because numbers come back from a JSON column as float64 and the plugin's fields may have changed since.
func stored(ctx context.Context, extension plugin.Extension, raw map[string]any) (fields.Values, error) {
	definitions, err := extension.Fields(ctx)
	if err != nil {
		return nil, err
	}
	values, invalid, err := fields.Validate(ctx, "extension", definitions, raw)
	if err != nil {
		return nil, err
	}
	for _, messages := range invalid.All() {
		return nil, plugin.Reject(messages[0])
	}

	return values, nil
}

func sameDate(a, b *date.Date) bool {
	if a == nil || b == nil {
		return a == b
	}

	return *a == *b
}

// StartApplying does nothing while a run for the change request is unfinished.
func StartApplying(ctx context.Context, id int64) error {
	_, err := workflow.StartOnce(ctx, fmt.Sprintf("change_requests.%d.apply", id), ApplyChange{ChangeRequestID: id})

	return err
}

// ApplyChange passes an approved change on to the backing system. When it fails, the change stays approved so that an administrator can try again.
type ApplyChange struct {
	ChangeRequestID int64 `json:"change_request_id"`
}

func (ApplyChange) WorkflowName() string { return "coldfront.change_requests.apply" }

func (a ApplyChange) Handle(run *workflow.Run) error {
	err := run.Do("provision", func(ctx context.Context) error {
		change, err := model.Find[models.ChangeRequest](ctx, a.ChangeRequestID)
		if err != nil {
			return err
		}

		return withExtension(ctx, change.AllocationID, provision)
	})
	if err != nil {
		return err
	}

	return run.Do("finish", func(ctx context.Context) error {
		return db.Transaction(ctx, func(ctx context.Context) error {
			change, err := model.Find[models.ChangeRequest](ctx, a.ChangeRequestID)
			if err != nil {
				return err
			}

			return model.Update(ctx, &change, db.Values{"status": models.ChangeApplied})
		})
	})
}

// Change is one value of a change request, formatted for reading.
type Change struct {
	Label string `json:"label"`
	From  string `json:"from"`
	To    string `json:"to"`
}

// Changes lists what a change request changes. It leaves out plugin values when the plugin isn't installed.
func Changes(ctx context.Context, change *models.ChangeRequest, allocation *models.Allocation) ([]Change, error) {
	changes := []Change{}
	if !sameDate(change.EndsOn, change.PreviousEndsOn) {
		changes = append(changes, Change{"End date", dateText(change.PreviousEndsOn), dateText(change.EndsOn)})
	}

	extension := plugin.From(ctx).Extension(allocation)
	if extension == nil {
		return changes, nil
	}
	definitions, err := extension.Fields(ctx)
	if err != nil {
		return nil, err
	}
	before := fields.Display(definitions, change.PreviousExtension.V)
	for i, after := range fields.Display(definitions, change.Extension.V) {
		if before[i].Value != after.Value {
			changes = append(changes, Change{after.Label, before[i].Value, after.Value})
		}
	}

	return changes, nil
}

func dateText(day *date.Date) string {
	if day == nil {
		return "No end date"
	}

	return day.Format("Jan 2, 2006")
}
