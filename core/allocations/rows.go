// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"

	"go.laravel.com/date"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// Row is an allocation as lists show it.
type Row struct {
	ID           int64  `json:"id"`
	Project      string `json:"project"`
	Resource     string `json:"resource"`
	ResourceType string `json:"resource_type"`
	// Available is false when the plugin for the resource isn't installed or the resource was deleted.
	Available bool          `json:"available"`
	Status    models.Status `json:"status"`
	EndsOn    *date.Date    `json:"ends_on"`
}

func Rows(ctx context.Context, allocations []models.Allocation) ([]Row, error) {
	if err := LoadResources(ctx, allocations); err != nil {
		return nil, err
	}
	registry := plugin.From(ctx)
	rows := make([]Row, 0, len(allocations))
	for _, allocation := range allocations {
		row := Row{
			ID:           allocation.ID,
			ResourceType: allocation.ResourceType,
			Status:       allocation.Status,
			EndsOn:       allocation.EndsOn,
		}
		if allocation.Project != nil {
			row.Project = allocation.Project.Name
		}
		if resource, ok := registry.Resource(allocation.ResourceType); ok {
			row.ResourceType = resource.Label
		}
		if allocation.Resource != nil {
			row.Resource, row.Available = allocation.Resource.ResourceName(), true
		}
		rows = append(rows, row)
	}

	return rows, nil
}
