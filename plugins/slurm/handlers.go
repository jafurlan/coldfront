// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

func index(r *web.Request) *web.Response {
	clusters, err := model.Query[Cluster]().OrderBy("name").With("partitions").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	levels, err := levels(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/slurm/Clusters", inertia.Props{
		"clusters": clusters, "levels": levels, "canManage": models.CurrentUser(r).IsAdmin,
	})
}

// slurmName holds the rules for a name that Slurm knows too.
func slurmName(name *string, unique validation.Rule) validation.FieldRules {
	return rule.Field(name, rule.Required, rule.Max(64),
		rule.Regex(`^[A-Za-z0-9][A-Za-z0-9._-]*$`).Message("Use only letters, digits, dots, dashes and underscores."),
		unique,
	)
}

// mayRename refuses a new name while open allocations use the old one, because Slurm would keep their accounts under it.
func mayRename(ctx context.Context, column string, value any, from, to string) error {
	if from == to {
		return nil
	}
	used, err := inUse(ctx, column, value)
	if err != nil {
		return err
	}
	if used {
		return plugin.Reject(fmt.Sprintf("Allocations use %s in Slurm under this name, so it can't change while they are open.", from))
	}

	return nil
}

func inUse(ctx context.Context, column string, value any) (bool, error) {
	return model.Query[Association]().
		Join("allocations", "allocations.id", "=", "slurm_associations.allocation_id").
		WhereEq("slurm_associations."+column, value).
		WhereIn("allocations.status", []models.Status{models.Requested, models.Approved, models.Active}).
		Exists(ctx)
}

type clusterForm struct {
	Name string `json:"name"`

	cluster Cluster
}

func (f *clusterForm) Rules() validation.Rules {
	return validation.For(f, slurmName(&f.Name, model.Unique[Cluster]().Ignore(f.cluster)))
}

func storeCluster(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[clusterForm]()
	if err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error { return model.Create(ctx, &Cluster{Name: form.Name}) })
}

func updateCluster(r *web.Request) *web.Response {
	cluster, err := plugin.Administered[Cluster](r, "cluster")
	if err != nil {
		return web.Fail(err)
	}
	form := clusterForm{cluster: cluster}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		if err := mayRename(ctx, "cluster_id", cluster.ID, cluster.Name, form.Name); err != nil {
			return err
		}

		return model.Update(ctx, &cluster, db.Values{"name": form.Name})
	})
}

func destroyCluster(r *web.Request) *web.Response {
	cluster, err := plugin.Administered[Cluster](r, "cluster")
	if err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		filled, err := model.Related[Partition](&cluster, "partitions").Exists(ctx)
		if err != nil {
			return err
		}
		if filled {
			return plugin.Reject("Delete the cluster's partitions first.")
		}

		return plugin.DeleteResource(ctx, &cluster)
	})
}

type partitionForm struct {
	Name     string `json:"name"`
	Nodes    int    `json:"nodes"`
	MaxHours int    `json:"max_hours"`
	Up       bool   `json:"up"`

	partition Partition
}

func (f *partitionForm) Rules() validation.Rules {
	return validation.For(f,
		slurmName(&f.Name, model.Unique[Partition]().Where("cluster_id", f.partition.ClusterID).Ignore(f.partition)),
		rule.Field(&f.Nodes, rule.Required, rule.Min(1), rule.Max(1_000_000)),
		rule.Field(&f.MaxHours, rule.Required, rule.Min(1), rule.Max(100_000)).Label("longest job"),
	)
}

func storePartition(r *web.Request) *web.Response {
	cluster, err := plugin.Administered[Cluster](r, "cluster")
	if err != nil {
		return web.Fail(err)
	}
	form := partitionForm{partition: Partition{ClusterID: cluster.ID}}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		return model.Create(ctx, &Partition{ClusterID: cluster.ID, Name: form.Name, Nodes: form.Nodes, MaxHours: form.MaxHours, Up: form.Up})
	})
}

func updatePartition(r *web.Request) *web.Response {
	partition, err := plugin.Administered[Partition](r, "partition")
	if err != nil {
		return web.Fail(err)
	}
	form := partitionForm{partition: partition}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		if err := mayRename(ctx, "partition_id", partition.ID, partition.Name, form.Name); err != nil {
			return err
		}

		return model.Update(ctx, &partition, db.Values{"name": form.Name, "nodes": form.Nodes, "max_hours": form.MaxHours, "up": form.Up})
	})
}

func destroyPartition(r *web.Request) *web.Response {
	partition, err := plugin.Administered[Partition](r, "partition")
	if err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error { return plugin.DeleteResource(ctx, &partition) })
}

type qosForm struct {
	Name        string `json:"name"`
	Description string `json:"description"`

	qos QOS
}

func (f *qosForm) Rules() validation.Rules {
	return validation.For(f,
		slurmName(&f.Name, model.Unique[QOS]().Ignore(f.qos)),
		rule.Field(&f.Description, rule.Required, rule.Max(100)),
	)
}

func storeQOS(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[qosForm]()
	if err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		return model.Create(ctx, &QOS{Name: form.Name, Description: form.Description})
	})
}

func updateQOS(r *web.Request) *web.Response {
	qos, err := plugin.Administered[QOS](r, "qos")
	if err != nil {
		return web.Fail(err)
	}
	form := qosForm{qos: qos}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		if err := mayRename(ctx, "qos", qos.Name, qos.Name, form.Name); err != nil {
			return err
		}

		return model.Update(ctx, &qos, db.Values{"name": form.Name, "description": form.Description})
	})
}

func destroyQOS(r *web.Request) *web.Response {
	qos, err := plugin.Administered[QOS](r, "qos")
	if err != nil {
		return web.Fail(err)
	}

	return done(r, func(ctx context.Context) error {
		used, err := inUse(ctx, "qos", qos.Name)
		if err != nil {
			return err
		}
		if used {
			return plugin.Reject(fmt.Sprintf("Open allocations use %s. Change their priority first.", qos.Name))
		}

		return model.Delete(ctx, &qos)
	})
}

func done(r *web.Request, change func(ctx context.Context) error) *web.Response {
	if err := db.Transaction(r, change); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
