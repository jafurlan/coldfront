// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package storage is a ColdFront plugin that allocates space on storage systems.
package storage

import (
	"context"
	"embed"
	"fmt"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type storage struct {
	client Client
}

func New(client Client) plugin.Plugin {
	return storage{client}
}

func (s storage) Register(app *laravel.Registrar) error {
	app.Migrations(migrations...)
	app.Seeders(laravel.Seeder{Name: "storage", Run: seed, WithoutEvents: true})
	app.Listeners(audit.Listeners[Resource]()...)
	app.Listeners(audit.Listeners[Quota]()...)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			route.Get("/storage-systems", index).Name("storage.index")
			route.Post("/storage-systems", store).Name("storage.store")
			route.Put("/storage-systems/{system}", update).Name("storage.update")
			route.Delete("/storage-systems/{system}", destroy).Name("storage.destroy")
		})
	})

	return nil
}

func (s storage) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:     "storage",
		Frontend: files,
		Resources: []plugin.ResourceType{{
			Model:     Resource{},
			Label:     "Storage",
			Offers:    offers,
			Extension: extension{s.client},
			Meter:     &plugin.Meter{Label: "Space used", Unit: plugin.Bytes, Read: s.read},
		}},
		Guards: []plugin.Guard{withinCapacity},
		Nav:    []plugin.NavItem{{Label: "Storage systems", Route: "storage.index"}},
		Slots:  []plugin.Slot{plugin.OnAllocation(plugin.Aside, s.usage), plugin.OnDashboard(plugin.Aside, space)},
	}
}

func offers(ctx context.Context) ([]plugin.Offer, error) {
	resources, err := model.Query[Resource]().OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	offers := make([]plugin.Offer, len(resources))
	for i, resource := range resources {
		offers[i] = plugin.Offer{ID: resource.ID, Name: resource.Name, Details: number.FileSize(resource.CapacityBytes) + " at " + resource.RootPath}
	}

	return offers, nil
}

// withinCapacity rejects an approval that would promise more space than the storage system has.
func withinCapacity(ctx context.Context, allocation *models.Allocation, to models.Status) error {
	if to != models.Approved || allocation.ResourceType != (Resource{}).MorphName() {
		return nil
	}
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return err
	}

	return hasRoom(ctx, quota.StorageResourceID, quota.HardLimitBytes)
}

// hasRoom rejects a request for more space than the storage system has left.
func hasRoom(ctx context.Context, resourceID, bytes int64) error {
	if bytes <= 0 {
		return nil
	}
	// Locking the resource makes approvals on it wait for each other, so two can't both claim the last space.
	resource, err := model.Query[Resource]().WhereEq("id", resourceID).LockForUpdate().First(ctx)
	if err != nil {
		return err
	}
	promised, err := promisedOn(ctx, resource.ID)
	if err != nil {
		return err
	}
	if free := resource.CapacityBytes - promised; bytes > free {
		return plugin.Reject(fmt.Sprintf("%s has %s free, and this needs %s more.",
			resource.Name, number.FileSize(max(free, 0)), number.FileSize(bytes)))
	}

	return nil
}

// promisedOn adds up the limits of the approved and active allocations on a storage system.
func promisedOn(ctx context.Context, resourceID int64) (int64, error) {
	return model.Query[Quota]().
		Join("allocations", "allocations.id", "=", "storage_quotas.allocation_id").
		WhereEq("storage_quotas.storage_resource_id", resourceID).
		WhereIn("allocations.status", []models.Status{models.Approved, models.Active}).
		Sum[int64](ctx, "storage_quotas.hard_limit_bytes")
}

func (s storage) read(ctx context.Context, allocation *models.Allocation) (plugin.Reading, error) {
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return plugin.Reading{}, err
	}
	used, err := s.client.Usage(ctx, quota.path(), quota.HardLimitBytes)

	return plugin.Reading{Used: used, Allowance: quota.HardLimitBytes}, err
}

func (s storage) usage(ctx context.Context, allocation *models.Allocation) (*plugin.Component, error) {
	if allocation.ResourceType != (Resource{}).MorphName() || allocation.Status != models.Active {
		return nil, nil
	}
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return nil, err
	}
	used, err := s.client.Usage(ctx, quota.path(), quota.HardLimitBytes)
	if err != nil {
		return nil, err
	}

	return &plugin.Component{Name: "plugins/storage/UsageCard", Props: map[string]any{
		"path":    quota.path(),
		"used":    number.FileSize(used),
		"limit":   number.FileSize(quota.HardLimitBytes),
		"percent": float64(used) / float64(quota.HardLimitBytes) * 100,
	}}, nil
}

type systemRow struct {
	ID       int64  `json:"id"`
	Name     string `json:"name"`
	RootPath string `json:"root_path"`
	Promised string `json:"promised"`
	Capacity string `json:"capacity"`
	// ExactCapacity isn't rounded, so saving the form leaves it as it is.
	ExactCapacity string  `json:"exact_capacity"`
	Percent       float64 `json:"percent"`
}

func index(r *web.Request) *web.Response {
	rows, err := systems(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/storage/Systems", inertia.Props{"systems": rows, "canManage": models.CurrentUser(r).IsAdmin})
}

func space(ctx context.Context, _ *models.User) (*plugin.Component, error) {
	rows, err := systems(ctx)
	if err != nil || len(rows) == 0 {
		return nil, err
	}

	return &plugin.Component{Name: "plugins/storage/SpaceCard", Props: map[string]any{"systems": rows}}, nil
}

func systems(ctx context.Context) ([]systemRow, error) {
	resources, err := model.Query[Resource]().OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	rows := make([]systemRow, 0, len(resources))
	for _, resource := range resources {
		promised, err := promisedOn(ctx, resource.ID)
		if err != nil {
			return nil, err
		}
		rows = append(rows, systemRow{
			ID:            resource.ID,
			Name:          resource.Name,
			RootPath:      resource.RootPath,
			Promised:      number.FileSize(promised),
			Capacity:      number.FileSize(resource.CapacityBytes),
			ExactCapacity: fields.ExactBytes(resource.CapacityBytes),
			Percent:       float64(promised) / float64(max(resource.CapacityBytes, 1)) * 100,
		})
	}

	return rows, nil
}

func seed(ctx context.Context) error {
	return model.CreateMany(ctx, []Resource{
		{Name: "Research storage", RootPath: "/projects", CapacityBytes: 100 << 40},
		{Name: "Scratch", RootPath: "/scratch", CapacityBytes: 5 << 40},
	})
}
