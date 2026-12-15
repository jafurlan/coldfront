// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package storage

import (
	"context"
	"fmt"
	"path"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

type extension struct {
	client Client
}

func (extension) Fields(context.Context) ([]fields.Field, error) {
	return []fields.Field{{
		Name:     "hard_limit_bytes",
		Label:    "Space",
		Help:     "How much space the project needs, such as 500 GB or 10 TB.",
		Type:     fields.Bytes,
		Required: true,
		Min:      new(int64(1 << 30)),
	}}, nil
}

func (extension) Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	limit, err := limitIn(values)
	if err != nil {
		return err
	}

	return model.Create(ctx, &Quota{
		AllocationID:      allocation.ID,
		StorageResourceID: allocation.ResourceID,
		HardLimitBytes:    limit,
	})
}

func (extension) Update(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	limit, err := limitIn(values)
	if err != nil {
		return err
	}
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return err
	}
	if err := hasRoom(ctx, quota.StorageResourceID, limit-quota.HardLimitBytes); err != nil {
		return err
	}

	return model.Update(ctx, &quota, db.Values{"hard_limit_bytes": limit})
}

func limitIn(values fields.Values) (int64, error) {
	limit, ok := values["hard_limit_bytes"].(int64)
	if !ok {
		return 0, fmt.Errorf("storage: hard_limit_bytes is %T, want int64", values["hard_limit_bytes"])
	}

	return limit, nil
}

func (extension) Values(ctx context.Context, allocation *models.Allocation) (fields.Values, error) {
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return nil, err
	}

	return fields.Values{"hard_limit_bytes": quota.HardLimitBytes}, nil
}

func (e extension) Provision(ctx context.Context, allocation *models.Allocation) error {
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return err
	}
	if err := e.client.SetQuota(ctx, quota.path(), quota.HardLimitBytes); err != nil {
		return fmt.Errorf("storage: setting the quota of %s: %w", quota.path(), err)
	}

	return model.Update(ctx, &quota, db.Values{"provisioned_at": date.Now(ctx)})
}

func (e extension) Deprovision(ctx context.Context, allocation *models.Allocation) error {
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return err
	}
	if err := e.client.RemoveQuota(ctx, quota.path()); err != nil {
		return fmt.Errorf("storage: removing the quota of %s: %w", quota.path(), err)
	}

	return model.Update(ctx, &quota, db.Values{"provisioned_at": nil})
}

func quotaOf(ctx context.Context, allocation *models.Allocation) (Quota, error) {
	return model.Query[Quota]().WhereEq("allocation_id", allocation.ID).With("storage_resource").First(ctx)
}

func (q Quota) path() string {
	return path.Join(q.StorageResource.RootPath, fmt.Sprintf("allocation-%d", q.AllocationID))
}
