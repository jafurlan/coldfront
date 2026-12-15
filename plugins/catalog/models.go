// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package catalog

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/schema"

	"coldfront.dev/core/fields"
)

// Resource is anything that administrators hand out themselves, such as a software license.
type Resource struct {
	ID          int64   `json:"id"`
	Name        string  `json:"name"`
	Description *string `json:"description"`
	// Available is false for a resource that nobody may request any more. Its allocations stay.
	Available bool `json:"available"`
	// Fields holds what a request asks.
	Fields    db.JSON[[]fields.Field] `json:"fields"`
	CreatedAt time.Time               `json:"-"`
	UpdatedAt time.Time               `json:"-"`
}

func (Resource) TableName() string { return "catalog_resources" }

func (Resource) MorphName() string { return "catalog.resource" }

func (r Resource) ResourceName() string { return r.Name }

// Request holds the answers of one allocation.
type Request struct {
	ID           int64
	AllocationID int64
	ResourceID   int64
	Answers      db.JSON[fields.Values]
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

func (Request) TableName() string { return "catalog_requests" }

func (Request) MorphName() string { return "catalog.request" }

var migrations = []db.Migration{
	{Name: "2026_12_19_200000_create_catalog_resources_table", Run: createResourcesTable},
	{Name: "2026_12_19_200100_create_catalog_requests_table", Run: createRequestsTable},
}

func createResourcesTable(ctx context.Context) error {
	return schema.Create(ctx, "catalog_resources", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.String("description").Nullable()
		table.Boolean("available")
		table.JSONB("fields")
		table.Timestamps()
	})
}

func createRequestsTable(ctx context.Context) error {
	return schema.Create(ctx, "catalog_requests", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Unique().Constrained().CascadeOnDelete()
		table.ForeignID("resource_id").References("catalog_resources").RestrictOnDelete()
		table.JSONB("answers")
		table.Timestamps()
	})
}
