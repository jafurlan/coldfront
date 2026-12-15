// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

var migrations = []db.Migration{
	{Name: "2026_12_15_200000_create_slurm_clusters_table", Run: createClustersTable},
	{Name: "2026_12_15_200100_create_slurm_partitions_table", Run: createPartitionsTable},
	{Name: "2026_12_15_200200_create_slurm_qos_table", Run: createQOSTable},
	{Name: "2026_12_15_200300_create_slurm_associations_table", Run: createAssociationsTable},
}

func createClustersTable(ctx context.Context) error {
	return schema.Create(ctx, "slurm_clusters", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.Timestamps()
	})
}

func createPartitionsTable(ctx context.Context) error {
	return schema.Create(ctx, "slurm_partitions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("cluster_id").References("slurm_clusters").CascadeOnDelete()
		table.String("name")
		table.Integer("nodes")
		table.Integer("max_hours")
		table.Boolean("up").Default(true)
		table.Timestamps()

		table.Unique("cluster_id", "name")
	})
}

func createQOSTable(ctx context.Context) error {
	return schema.Create(ctx, "slurm_qos", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.String("description")
		table.Timestamps()
	})
}

func createAssociationsTable(ctx context.Context) error {
	return schema.Create(ctx, "slurm_associations", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Unique().Constrained().CascadeOnDelete()
		table.ForeignID("cluster_id").References("slurm_clusters").RestrictOnDelete()
		table.ForeignID("partition_id").Nullable().References("slurm_partitions").RestrictOnDelete()
		table.BigInteger("cpu_hours")
		table.String("qos").Nullable()
		table.Timestamp("provisioned_at").Nullable()
		table.Timestamps()
	})
}
