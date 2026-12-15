// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"

	"go.laravel.com/model"

	"coldfront.dev/core/events"
	"coldfront.dev/core/models"
)

// syncMembers is the job that updates a project's Slurm accounts after its members change.
type syncMembers struct {
	ProjectID int64 `json:"project_id"`
}

func queueSync(e events.ProjectMembersChanged) syncMembers {
	return syncMembers{ProjectID: e.ProjectID}
}

func (syncMembers) JobName() string { return "slurm.sync_members" }

func (j syncMembers) Handle(ctx context.Context) error {
	allocations, err := model.Query[models.Allocation]().
		WhereEq("project_id", j.ProjectID).
		WhereEq("status", models.Active).
		WhereIn("resource_type", []string{Cluster{}.MorphName(), Partition{}.MorphName()}).
		Get(ctx)
	if err != nil {
		return err
	}
	for _, allocation := range allocations {
		association, err := associationOf(ctx, allocation.ID)
		if err != nil {
			return err
		}
		if err := (extension{clientFrom(ctx)}).push(ctx, j.ProjectID, association); err != nil {
			return err
		}
	}

	return nil
}
