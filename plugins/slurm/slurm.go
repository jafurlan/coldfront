// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package slurm is a ColdFront plugin that allocates time on Slurm clusters.
package slurm

import (
	"context"
	"embed"
	"fmt"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/model"
	"go.laravel.com/routing"

	"coldfront.dev/core/audit"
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

func (s slurm) Register(app *laravel.Registrar) error {
	app.Migrations(migrations...)
	app.Seeders(laravel.Seeder{Name: "slurm", Run: seed, WithoutEvents: true})
	app.Listeners(audit.Listeners[Cluster]()...)
	app.Listeners(audit.Listeners[Partition]()...)
	app.Listeners(audit.Listeners[QOS]()...)
	app.Listeners(audit.Listeners[Association]()...)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Prefix("/slurm").Name("slurm.").Group(func(route *routing.Router) {
			route.Get("/", index).Name("index")
			route.Post("/clusters", storeCluster).Name("clusters.store")
			route.Put("/clusters/{cluster}", updateCluster).Name("clusters.update")
			route.Delete("/clusters/{cluster}", destroyCluster).Name("clusters.destroy")
			route.Post("/clusters/{cluster}/partitions", storePartition).Name("partitions.store")
			route.Put("/partitions/{partition}", updatePartition).Name("partitions.update")
			route.Delete("/partitions/{partition}", destroyPartition).Name("partitions.destroy")
			route.Post("/qos", storeQOS).Name("qos.store")
			route.Put("/qos/{qos}", updateQOS).Name("qos.update")
			route.Delete("/qos/{qos}", destroyQOS).Name("qos.destroy")
		})
	})

	return nil
}

func (s slurm) Manifest() plugin.Manifest {
	extension := extension{s.client}
	meter := &plugin.Meter{Label: "CPU hours used", Unit: plugin.CPUHours, Cumulative: true, Read: s.read}

	return plugin.Manifest{
		Name:     "slurm",
		Frontend: files,
		Resources: []plugin.ResourceType{
			{Model: Cluster{}, Label: "Slurm cluster", Offers: clusters, Extension: extension, Meter: meter},
			{Model: Partition{}, Label: "Slurm partition", Offers: partitions, Extension: extension, Meter: meter},
		},
		Nav:    []plugin.NavItem{{Label: "Clusters", Route: "slurm.index"}},
		Slots:  []plugin.Slot{plugin.OnAllocation(plugin.Aside, s.card)},
		Charts: []plugin.ChartSource{hoursByMonth},
	}
}

func clusters(ctx context.Context) ([]plugin.Offer, error) {
	records, err := model.Query[Cluster]().OrderBy("name").With("partitions").Get(ctx)
	if err != nil {
		return nil, err
	}
	offers := make([]plugin.Offer, 0, len(records))
	for _, cluster := range records {
		nodes := 0
		for _, partition := range cluster.Partitions {
			nodes += partition.Nodes
		}
		offers = append(offers, plugin.Offer{
			ID:      cluster.ID,
			Name:    cluster.Name,
			Details: fmt.Sprintf("Every partition, %d nodes", nodes),
		})
	}

	return offers, nil
}

// partitions leaves out the ones that are down.
func partitions(ctx context.Context) ([]plugin.Offer, error) {
	records, err := model.Query[Partition]().WhereEq("up", true).With("cluster").OrderBy("cluster_id").OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	offers := make([]plugin.Offer, 0, len(records))
	for _, partition := range records {
		offers = append(offers, plugin.Offer{
			ID:      partition.ID,
			Name:    partition.Name,
			Details: fmt.Sprintf("On %s, %d nodes, jobs up to %d hours", partition.Cluster.Name, partition.Nodes, partition.MaxHours),
		})
	}

	return offers, nil
}

func (s slurm) read(ctx context.Context, allocation *models.Allocation) (plugin.Reading, error) {
	association, err := associationOf(ctx, allocation.ID)
	if err != nil {
		return plugin.Reading{}, err
	}
	used, err := s.client.UsedCPUMinutes(ctx, association.describe())

	return plugin.Reading{Used: used / 60, Allowance: association.CPUHours}, err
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

func seed(ctx context.Context) error {
	for _, level := range []QOS{
		{Name: "normal", Description: "Normal"},
		{Name: "high", Description: "High, for deadlines"},
	} {
		if err := model.Create(ctx, &level); err != nil {
			return err
		}
	}

	for _, cluster := range []Cluster{
		{Name: "glacier", Partitions: []Partition{
			{Name: "general", Nodes: 240, MaxHours: 72, Up: true},
			{Name: "gpu", Nodes: 32, MaxHours: 48, Up: true},
			{Name: "largemem", Nodes: 8, MaxHours: 72, Up: false},
		}},
		{Name: "moraine", Partitions: []Partition{{Name: "teaching", Nodes: 16, MaxHours: 4, Up: true}}},
	} {
		partitions := cluster.Partitions
		if err := model.Create(ctx, &cluster); err != nil {
			return err
		}
		if err := model.CreateManyRelated(ctx, &cluster, "partitions", partitions); err != nil {
			return err
		}
	}

	return nil
}
