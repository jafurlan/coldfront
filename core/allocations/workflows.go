// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"errors"
	"fmt"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// Provision creates an approved allocation on its backing system, then activates it. When it fails, the allocation stays approved so that an administrator can try again.
type Provision struct {
	AllocationID int64 `json:"allocation_id"`
}

func (Provision) WorkflowName() string { return "coldfront.allocations.provision" }

func (p Provision) Handle(run *workflow.Run) error {
	err := run.Do("provision", func(ctx context.Context) error { return provision(ctx, p.AllocationID) })
	if err != nil {
		return err
	}

	return run.Do("activate", func(ctx context.Context) error {
		return Transition(ctx, p.AllocationID, models.Active)
	})
}

// Deprovision removes a revoked or expired allocation from its backing system.
type Deprovision struct {
	AllocationID int64 `json:"allocation_id"`
}

func (Deprovision) WorkflowName() string { return "coldfront.allocations.deprovision" }

func (d Deprovision) Handle(run *workflow.Run) error {
	return run.Do("deprovision", func(ctx context.Context) error {
		allocation, extension, err := find(ctx, d.AllocationID)
		if err != nil {
			return err
		}

		return extension.Deprovision(ctx, &allocation)
	})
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

		return provision(ctx, change.AllocationID)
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

// SyncProject is the job that provisions a project's active allocations again after its members change.
type SyncProject struct {
	ProjectID int64 `json:"project_id"`
}

func (SyncProject) JobName() string { return "coldfront.projects.sync" }

func (s SyncProject) Handle(ctx context.Context) error {
	allocations, err := model.Query[models.Allocation]().WhereEq("project_id", s.ProjectID).WhereEq("status", models.Active).Get(ctx)
	if err != nil {
		return err
	}
	registry := plugin.From(ctx)
	for _, allocation := range allocations {
		if _, installed := registry.Resource(allocation.ResourceType); installed {
			err = errors.Join(err, provision(ctx, allocation.ID))
		}
	}

	return err
}

func provision(ctx context.Context, id int64) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		// A revocation or expiry waits for this lock, so its cleanup can't run before the backend call below ends.
		allocation, extension, err := find(ctx, id)
		if err != nil || allocation.Status.Closed() {
			return err
		}

		return extension.Provision(ctx, &allocation)
	})
}

// find locks the allocation when it runs in a transaction. Without the lock in provision, a revocation could clean up while the backend call runs, and the call would then bring the allocation back.
func find(ctx context.Context, id int64) (models.Allocation, plugin.Extension, error) {
	allocation, err := model.Query[models.Allocation]().WhereEq("id", id).LockForUpdate().First(ctx)
	if err != nil {
		return allocation, nil, err
	}
	resource, installed := plugin.From(ctx).Resource(allocation.ResourceType)
	if !installed {
		return allocation, nil, workflow.Fatal(fmt.Errorf("the plugin for resource type %q isn't installed", allocation.ResourceType))
	}

	return allocation, resource.Extension, nil
}
