// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package storage is a ColdFront plugin that allocates space on storage systems.
package storage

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

type storage struct {
	client Client
}

func New(client Client) plugin.Plugin {
	return storage{client}
}

func (s storage) Register(app *laravel.Registrar) error {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		return err
	}

	app.Migrations(migrations...)
	app.Listeners(audit.Listeners[Quota]()...)
	app.Assets("storage", dist)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Get("/storage-systems", index).Name("storage.index")
	})

	return nil
}

func (s storage) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:       "storage",
		Label:      "Storage",
		Script:     "plugin.js",
		Stylesheet: "plugin.css",
		Resources: []plugin.ResourceType{{
			Model:     Resource{},
			Label:     "Storage",
			Options:   options,
			Extension: extension{s.client},
		}},
		Guards: []plugin.Guard{withinCapacity},
		Nav:    []plugin.NavItem{{Label: "Storage systems", Route: "storage.index"}},
		Slots:  []plugin.Slot{plugin.OnAllocation(plugin.Aside, s.usage)},
	}
}

func options(ctx context.Context) ([]fields.Option, error) {
	resources, err := model.Query[Resource]().OrderBy("name").Get(ctx)
	if err != nil {
		return nil, err
	}
	options := make([]fields.Option, 0, len(resources))
	for _, resource := range resources {
		options = append(options, fields.Option{Value: strconv.FormatInt(resource.ID, 10), Label: resource.Name, Details: fields.FormatBytes(resource.CapacityBytes) + " at " + resource.RootPath})
	}

	return options, nil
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
			resource.Name, fields.FormatBytes(max(free, 0)), fields.FormatBytes(bytes)))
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

func (s storage) usage(ctx context.Context, allocation *models.Allocation) (*plugin.Component, error) {
	if allocation.ResourceType != (Resource{}).MorphName() || allocation.Status != models.Active {
		return nil, nil
	}
	quota, err := quotaOf(ctx, allocation)
	if err != nil {
		return nil, err
	}
	if quota.ProvisionedAt == nil {
		return nil, nil
	}
	used, err := s.client.Usage(ctx, quota.path(), quota.HardLimitBytes)
	if err != nil {
		return nil, err
	}

	return &plugin.Component{Name: "plugins/storage/UsageCard", Props: map[string]any{
		"path":    quota.path(),
		"used":    fields.FormatBytes(used),
		"limit":   fields.FormatBytes(quota.HardLimitBytes),
		"percent": float64(used) / float64(quota.HardLimitBytes) * 100,
	}}, nil
}

type systemRow struct {
	ID       int64   `json:"id"`
	Name     string  `json:"name"`
	RootPath string  `json:"root_path"`
	Promised string  `json:"promised"`
	Capacity string  `json:"capacity"`
	Percent  float64 `json:"percent"`
}

func index(r *web.Request) *web.Response {
	resources, err := model.Query[Resource]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	rows := make([]systemRow, 0, len(resources))
	for _, resource := range resources {
		promised, err := promisedOn(r, resource.ID)
		if err != nil {
			return web.Fail(err)
		}
		rows = append(rows, systemRow{
			ID:       resource.ID,
			Name:     resource.Name,
			RootPath: resource.RootPath,
			Promised: fields.FormatBytes(promised),
			Capacity: fields.FormatBytes(resource.CapacityBytes),
			Percent:  float64(promised) / float64(max(resource.CapacityBytes, 1)) * 100,
		})
	}

	return inertia.Render("plugins/storage/Systems", inertia.Props{"systems": rows})
}
