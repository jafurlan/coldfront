// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package slurm is a ColdFront plugin that allocates time on Slurm clusters.
package slurm

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"strconv"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type slurm struct {
	client Client
}

func New(client Client) plugin.Plugin {
	return slurm{client}
}

// service lets jobs reach the client, because a job is rebuilt from JSON and can't carry it.
type service struct {
	client Client
}

func clientFrom(ctx context.Context) Client {
	return laravel.ServicesOf[*service](ctx).client
}

func (s slurm) Register(app *laravel.Registrar) error {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		return err
	}

	app.Services(&service{s.client})
	app.Migrations(migrations...)
	app.Seeders(laravel.Seeder{Name: "slurm", Run: seed, WithoutEvents: true})
	app.Listeners(audit.Listeners[Association]()...)
	app.Listeners(laravel.ListenQueued(queueSync))
	app.Assets("slurm", dist)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Get("/slurm", index).Name("slurm.index")
	})

	return nil
}

func (s slurm) Manifest() plugin.Manifest {
	extension := extension{s.client}

	return plugin.Manifest{
		Name:       "slurm",
		Label:      "Slurm",
		Script:     "plugin.js",
		Stylesheet: "plugin.css",
		Resources: []plugin.ResourceType{
			{Model: Cluster{}, Label: "Slurm cluster", Options: clusters, Extension: extension},
			{Model: Partition{}, Label: "Slurm partition", Options: partitions, Extension: extension},
		},
		Nav:   []plugin.NavItem{{Label: "Clusters", Route: "slurm.index"}},
		Slots: []plugin.Slot{plugin.OnAllocation(plugin.Aside, s.card)},
	}
}

func clusters(ctx context.Context) ([]fields.Option, error) {
	records, err := model.Query[Cluster]().OrderBy("name").With("partitions").Get(ctx)
	if err != nil {
		return nil, err
	}
	options := make([]fields.Option, 0, len(records))
	for _, cluster := range records {
		nodes := 0
		for _, partition := range cluster.Partitions {
			nodes += partition.Nodes
		}
		options = append(options, fields.Option{
			Value:   strconv.FormatInt(cluster.ID, 10),
			Label:   cluster.Name,
			Details: fmt.Sprintf("Every partition, %d nodes", nodes),
		})
	}

	return options, nil
}

// partitions leaves out the ones that are down.
func partitions(ctx context.Context) ([]fields.Option, error) {
	records, err := model.Query[Partition]().WhereEq("up", true).With("cluster").OrderBy("cluster_id").OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	options := make([]fields.Option, 0, len(records))
	for _, partition := range records {
		options = append(options, fields.Option{
			Value:   strconv.FormatInt(partition.ID, 10),
			Label:   partition.Name,
			Details: fmt.Sprintf("On %s, %d nodes, jobs up to %d hours", partition.Cluster.Name, partition.Nodes, partition.MaxHours),
		})
	}

	return options, nil
}

func (s slurm) card(ctx context.Context, allocation *models.Allocation) (*plugin.Component, error) {
	isSlurm := allocation.ResourceType == Cluster{}.MorphName() || allocation.ResourceType == Partition{}.MorphName()
	if !isSlurm || allocation.Status != models.Active {
		return nil, nil
	}
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return nil, err
	}
	account := association.describe()
	used, err := s.client.UsedCPUMinutes(ctx, account)
	if err != nil {
		return nil, err
	}

	return &plugin.Component{Name: "plugins/slurm/AccountCard", Props: map[string]any{
		"cluster":   account.Cluster,
		"account":   account.Name,
		"partition": account.Partition,
		"qos":       account.QOS,
		"usedHours": used / 60,
		"hours":     association.CPUHours,
	}}, nil
}

func index(r *web.Request) *web.Response {
	records, err := model.Query[Cluster]().OrderBy("name").With("partitions").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/slurm/Clusters", inertia.Props{"clusters": records})
}

func seed(ctx context.Context) error {
	for _, level := range []QOS{
		{Name: "normal", Description: "Normal"},
		{Name: "high", Description: "High, for deadlines"},
	} {
		if err := model.Create(ctx, &level); err != nil {
			return err
		}
	}

	for name, partitions := range map[string][]Partition{
		"glacier": {
			{Name: "general", Nodes: 240, MaxHours: 72, Up: true},
			{Name: "gpu", Nodes: 32, MaxHours: 48, Up: true},
			{Name: "largemem", Nodes: 8, MaxHours: 72, Up: false},
		},
		"moraine": {{Name: "teaching", Nodes: 16, MaxHours: 4, Up: true}},
	} {
		cluster := Cluster{Name: name}
		if err := model.Create(ctx, &cluster); err != nil {
			return err
		}
		for _, partition := range partitions {
			partition.ClusterID = cluster.ID
			if err := model.Create(ctx, &partition); err != nil {
				return err
			}
		}
	}

	return nil
}
