// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"fmt"
	"time"
)

type Cluster struct {
	ID        int64     `json:"id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"-"`
	UpdatedAt time.Time `json:"-"`

	Partitions []Partition `json:"partitions,omitzero" model:"has_many,foreign_key=cluster_id"`
}

func (Cluster) TableName() string { return "slurm_clusters" }

func (Cluster) MorphName() string { return "slurm.cluster" }

func (c Cluster) ResourceName() string { return c.Name }

type Partition struct {
	ID        int64     `json:"id"`
	ClusterID int64     `json:"cluster_id"`
	Name      string    `json:"name"`
	Nodes     int       `json:"nodes"`
	MaxHours  int       `json:"max_hours"`
	Up        bool      `json:"up"`
	CreatedAt time.Time `json:"-"`
	UpdatedAt time.Time `json:"-"`

	Cluster *Cluster `json:"cluster,omitzero" model:"belongs_to"`
}

func (Partition) TableName() string { return "slurm_partitions" }

func (Partition) MorphName() string { return "slurm.partition" }

func (p Partition) ResourceName() string { return p.Name }

// QOS is a Slurm quality of service, which sets a job's priority.
type QOS struct {
	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"-"`
	UpdatedAt   time.Time `json:"-"`
}

func (QOS) TableName() string { return "slurm_qos" }

// Association is the Slurm data of one allocation.
type Association struct {
	ID            int64      `json:"id"`
	AllocationID  int64      `json:"allocation_id"`
	ClusterID     int64      `json:"cluster_id"`
	PartitionID   *int64     `json:"partition_id"`
	CPUHours      int64      `json:"cpu_hours"`
	QOS           *string    `json:"qos"`
	ProvisionedAt *time.Time `json:"provisioned_at"`
	CreatedAt     time.Time  `json:"-"`
	UpdatedAt     time.Time  `json:"-"`

	Cluster   *Cluster   `json:"cluster,omitzero" model:"belongs_to"`
	Partition *Partition `json:"partition,omitzero" model:"belongs_to"`
}

func (Association) TableName() string { return "slurm_associations" }

func (a Association) AuditSubject() (string, int64) { return "slurm.association", a.ID }

// account is unique to the allocation, so two allocations of one project can't overwrite each other's limits.
func (a Association) account() string { return fmt.Sprintf("coldfront-%d", a.AllocationID) }
