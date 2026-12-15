// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package storage

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

// Migrations of every package run together in name order, so these names must sort after the core migrations they refer to.
var migrations = []db.Migration{
	{Name: "2026_12_14_200000_create_storage_resources_table", Run: createResourcesTable},
	{Name: "2026_12_14_200100_create_storage_quotas_table", Run: createQuotasTable},
	{Name: "2026_12_15_210000_drop_provisioned_at_from_storage_quotas", Run: dropProvisionedAt},
}

func createResourcesTable(ctx context.Context) error {
	return schema.Create(ctx, "storage_resources", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.String("root_path")
		table.BigInteger("capacity_bytes")
		table.Timestamps()
	})
}

func createQuotasTable(ctx context.Context) error {
	return schema.Create(ctx, "storage_quotas", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Unique().Constrained().CascadeOnDelete()
		table.ForeignID("storage_resource_id").Constrained().RestrictOnDelete()
		table.BigInteger("hard_limit_bytes")
		table.Timestamp("provisioned_at").Nullable()
		table.Timestamps()
	})
}

func dropProvisionedAt(ctx context.Context) error {
	return schema.Alter(ctx, "storage_quotas", func(table *schema.Blueprint) {
		table.DropColumn("provisioned_at")
	})
}
