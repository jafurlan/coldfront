// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"
	"fmt"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

type extension struct {
	client Client
}

func (extension) Fields(ctx context.Context) ([]fields.Field, error) {
	records, err := model.Query[QOS]().OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	levels := make([]fields.Option, 0, len(records))
	for _, record := range records {
		levels = append(levels, fields.Option{Value: record.Name, Label: record.Description})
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
		{Name: "qos", Label: "Priority", Type: fields.Select, Options: levels},
	}, nil
}

func (extension) Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	limits, err := limitsIn(values)
	if err != nil {
		return err
	}
	association := Association{AllocationID: allocation.ID, CPUHours: limits.hours, QOS: limits.qos}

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
	limits, err := limitsIn(values)
	if err != nil {
		return err
	}
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return err
	}

	return model.Update(ctx, &association, db.Values{"cpu_hours": limits.hours, "qos": limits.qos})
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
	if err := e.push(ctx, allocation.ProjectID, association); err != nil {
		return err
	}

	return model.Update(ctx, &association, db.Values{"provisioned_at": date.Now(ctx)})
}

func (e extension) Deprovision(ctx context.Context, allocation *models.Allocation) error {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return err
	}
	if err := e.client.RemoveAccount(ctx, association.Cluster.Name, association.account()); err != nil {
		return fmt.Errorf("slurm: removing the account %s: %w", association.account(), err)
	}

	return model.Update(ctx, &association, db.Values{"provisioned_at": nil})
}

func (e extension) push(ctx context.Context, projectID int64, association Association) error {
	account := association.describe()
	project, err := model.Query[models.Project]().WhereEq("id", projectID).With("owner", "members").First(ctx)
	if err != nil {
		return err
	}
	account.Users = append(account.Users, project.Owner.Email)
	for _, member := range project.Members {
		if member.ID != project.OwnerID {
			account.Users = append(account.Users, member.Email)
		}
	}
	if err := e.client.SetAccount(ctx, account); err != nil {
		return fmt.Errorf("slurm: setting the account %s: %w", account.Name, err)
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

type limits struct {
	hours int64
	qos   *string
}

func limitsIn(values fields.Values) (limits, error) {
	hours, ok := values["cpu_hours"].(int64)
	if !ok {
		return limits{}, fmt.Errorf("slurm: cpu_hours is %T, want int64", values["cpu_hours"])
	}
	found := limits{hours: hours}
	if qos, ok := values["qos"].(string); ok {
		found.qos = &qos
	}

	return found, nil
}

func associationOf(ctx context.Context, allocationID int64) (Association, error) {
	return model.Query[Association]().WhereEq("allocation_id", allocationID).With("cluster", "partition").First(ctx)
}
