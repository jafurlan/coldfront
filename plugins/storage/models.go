// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package storage

import "time"

type Resource struct {
	ID            int64     `json:"id"`
	Name          string    `json:"name"`
	RootPath      string    `json:"root_path"`
	CapacityBytes int64     `json:"capacity_bytes"`
	CreatedAt     time.Time `json:"-"`
	UpdatedAt     time.Time `json:"-"`
}

func (Resource) TableName() string { return "storage_resources" }

func (Resource) MorphName() string { return "storage.resource" }

func (r Resource) ResourceName() string { return r.Name }

// Quota is the storage data of one allocation.
type Quota struct {
	ID                int64      `json:"id"`
	AllocationID      int64      `json:"allocation_id"`
	StorageResourceID int64      `json:"storage_resource_id"`
	HardLimitBytes    int64      `json:"hard_limit_bytes"`
	ProvisionedAt     *time.Time `json:"provisioned_at"`
	CreatedAt         time.Time  `json:"-"`
	UpdatedAt         time.Time  `json:"-"`

	StorageResource *Resource `json:"storage_resource,omitzero" model:"belongs_to"`
}

func (q Quota) AuditSubject() (string, int64) { return "storage.quota", q.ID }

func (Quota) TableName() string { return "storage_quotas" }
