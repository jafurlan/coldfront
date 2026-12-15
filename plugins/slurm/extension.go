// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"
	"fmt"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

type extension struct {
	client Client
}

// levels is loaded once for each request, because the request form asks for the fields of every cluster and partition.
var levels = laravel.Once(func(ctx context.Context) ([]QOS, error) {
	return model.Query[QOS]().OrderBy("name").Get(ctx)
})

func (extension) Fields(ctx context.Context, _ int64) ([]fields.Field, error) {
	records, err := levels(ctx)
	if err != nil {
		return nil, err
	}
	options := make([]fields.Option, 0, len(records))
	for _, record := range records {
		options = append(options, fields.Option{Value: record.Name, Label: record.Description})
	}

	return []fields.Field{
		{
			Name:     "cpu_hours",
			Label:    "CPU hours",
			Help:     "One core for one hour is one CPU hour.",
			Type:     fields.Integer,
			Required: true,
			Min:      new(int64(1)),
		},
		{Name: "qos", Label: "Priority", Type: fields.Select, Options: options},
	}, nil
}

func (extension) Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	association := Association{AllocationID: allocation.ID, CPUHours: values["cpu_hours"].(int64)}
	if qos, ok := values["qos"].(string); ok {
		association.QOS = &qos
	}

	switch allocation.ResourceType {
	case Cluster{}.MorphName():
		association.ClusterID = allocation.ResourceID
	case Partition{}.MorphName():
		partition, err := model.Find[Partition](ctx, allocation.ResourceID)
		if err != nil {
			return err
		}
		association.ClusterID, association.PartitionID = partition.ClusterID, &partition.ID
	default:
		return fmt.Errorf("slurm: unexpected resource type %q", allocation.ResourceType)
	}

	return model.Create(ctx, &association)
}

func (extension) Update(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return err
	}

	return model.Update(ctx, &association, db.Values(values))
}

func (extension) Values(ctx context.Context, allocation *models.Allocation) (fields.Values, error) {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return nil, err
	}
	values := fields.Values{"cpu_hours": association.CPUHours, "qos": nil}
	if association.QOS != nil {
		values["qos"] = *association.QOS
	}

	return values, nil
}

func (e extension) Provision(ctx context.Context, allocation *models.Allocation) error {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return err
	}
	project, err := model.Query[models.Project]().WhereEq("id", allocation.ProjectID).With("owner", "members").First(ctx)
	if err != nil {
		return err
	}
	account := association.describe()
	for _, user := range project.ActiveUsers() {
		account.Users = append(account.Users, user.Username)
	}
	if err := e.client.SetAccount(ctx, account); err != nil {
		return fmt.Errorf("slurm: setting the account %s: %w", account.Name, err)
	}

	return nil
}

func (e extension) Deprovision(ctx context.Context, allocation *models.Allocation) error {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return err
	}
	if err := e.client.RemoveAccount(ctx, association.Cluster.Name, association.account()); err != nil {
		return fmt.Errorf("slurm: removing the account %s: %w", association.account(), err)
	}

	return nil
}

func (a Association) describe() Account {
	account := Account{Cluster: a.Cluster.Name, Name: a.account(), CPUMinutes: a.CPUHours * 60}
	if a.Partition != nil {
		account.Partition = a.Partition.Name
	}
	if a.QOS != nil {
		account.QOS = *a.QOS
	}

	return account
}

func associationOf(ctx context.Context, allocationID int64) (Association, error) {
	return model.Query[Association]().WhereEq("allocation_id", allocationID).With("cluster", "partition").First(ctx)
}
