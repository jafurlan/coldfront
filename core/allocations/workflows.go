// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"fmt"

	"go.laravel.com/model"
	"go.laravel.com/workflow"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// StartProvisioning does nothing while a run for the allocation is unfinished.
func StartProvisioning(ctx context.Context, id int64) error {
	_, err := workflow.StartOnce(ctx, fmt.Sprintf("allocations.%d.provision", id), Provision{AllocationID: id})

	return err
}

// Provision creates an approved allocation on its backing system, then activates it. When it fails, the allocation stays approved so that an administrator can try again.
type Provision struct {
	AllocationID int64 `json:"allocation_id"`
}

func (Provision) WorkflowName() string { return "coldfront.allocations.provision" }

func (p Provision) Handle(run *workflow.Run) error {
	err := run.Do("provision", func(ctx context.Context) error {
		return withExtension(ctx, p.AllocationID, provision)
	})
	if err != nil {
		return err
	}

	return run.Do("activate", func(ctx context.Context) error {
		return Transition(ctx, p.AllocationID, models.Active)
	})
}

// Deprovision removes a revoked allocation from its backing system.
type Deprovision struct {
	AllocationID int64 `json:"allocation_id"`
}

func (Deprovision) WorkflowName() string { return "coldfront.allocations.deprovision" }

func (d Deprovision) Handle(run *workflow.Run) error {
	return run.Do("deprovision", func(ctx context.Context) error {
		return withExtension(ctx, d.AllocationID, plugin.Extension.Deprovision)
	})
}

// provision skips an allocation that was revoked while its workflow waited for another try, so the retry doesn't bring it back.
func provision(extension plugin.Extension, ctx context.Context, allocation *models.Allocation) error {
	if allocation.Status != models.Approved && allocation.Status != models.Active {
		return nil
	}

	return extension.Provision(ctx, allocation)
}

func withExtension(ctx context.Context, id int64, work func(plugin.Extension, context.Context, *models.Allocation) error) error {
	allocation, err := model.Find[models.Allocation](ctx, id)
	if err != nil {
		return err
	}
	registry := plugin.From(ctx)
	if _, ok := registry.Resource(allocation.ResourceType); !ok {
		return workflow.Fatal(fmt.Errorf("the plugin for resource type %q isn't installed", allocation.ResourceType))
	}
	if extension := registry.Extension(&allocation); extension != nil {
		return work(extension, ctx, &allocation)
	}

	return nil
}
