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
	StartsOn  *date.Date    `json:"starts_on"`
	EndsOn    *date.Date    `json:"ends_on"`
	Tags      []models.Tag  `json:"tags,omitzero"`
}

// NewRow expects the allocation's project and resource to be loaded. See LoadResources.
func NewRow(ctx context.Context, allocation models.Allocation) Row {
	row := Row{
		ID:           allocation.ID,
		Resource:     "Unavailable resource",
		ResourceType: allocation.ResourceType,
		Status:       allocation.Status,
		StartsOn:     allocation.StartsOn,
		EndsOn:       allocation.EndsOn,
		Tags:         allocation.Tags,
	}
	if allocation.Project != nil {
		row.Project = allocation.Project.Name
	}
	if resource, ok := plugin.From(ctx).Resource(allocation.ResourceType); ok {
		row.ResourceType = resource.Label
	}
	if allocation.Resource != nil {
		row.Resource, row.Available = allocation.Resource.ResourceName(), true
	}

	return row
}
