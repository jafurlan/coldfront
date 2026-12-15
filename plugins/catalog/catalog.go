// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package catalog is a ColdFront plugin for resources that administrators define on a page, each with its own questions. No system sets them up, so they are active as soon as someone approves them.
package catalog

import (
	"context"
	"embed"
	"maps"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/routing"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type catalog struct{}

func New() plugin.Plugin { return catalog{} }

func (catalog) Register(app *laravel.Registrar) error {
	app.Migrations(migrations...)
	app.Listeners(audit.Listeners[Resource]()...)
	app.Listeners(audit.Listeners[Request]()...)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			route.Resource("catalog", routing.Resource{
				Index: index, Store: store, Edit: edit, Update: update, Destroy: destroy,
				Parameter: "resource",
			})
			route.Post("/catalog/{resource}/fields", storeField).Name("catalog.fields.store")
			route.Delete("/catalog/{resource}/fields/{field}", destroyField).Name("catalog.fields.destroy")
		})
	})

	return nil
}

func (catalog) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:      "catalog",
		Frontend:  files,
		Resources: []plugin.ResourceType{{Model: Resource{}, Label: "Other resource", Offers: offers, Extension: extension{}}},
		Nav:       []plugin.NavItem{{Label: "Catalog", Route: "catalog.index", AdminOnly: true}},
	}
}

// catalogued is loaded once for each request, because the request form asks for the fields of every resource.
var catalogued = laravel.Once(func(ctx context.Context) ([]Resource, error) {
	return model.Query[Resource]().OrderBy("name").Get(ctx)
})

func offers(ctx context.Context) ([]plugin.Offer, error) {
	resources, err := catalogued(ctx)
	if err != nil {
		return nil, err
	}
	offers := []plugin.Offer{}
	for _, resource := range resources {
		if !resource.Available {
			continue
		}
		offer := plugin.Offer{ID: resource.ID, Name: resource.Name}
		if resource.Description != nil {
			offer.Details = *resource.Description
		}
		offers = append(offers, offer)
	}

	return offers, nil
}

type extension struct{}

func (extension) Fields(ctx context.Context, resourceID int64) ([]fields.Field, error) {
	resources, err := catalogued(ctx)
	if err != nil {
		return nil, err
	}
	for _, resource := range resources {
		if resource.ID == resourceID {
			return resource.Fields.V, nil
		}
	}

	return nil, nil
}

func (extension) Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	return model.Create(ctx, &Request{
		AllocationID: allocation.ID, ResourceID: allocation.ResourceID, Answers: db.NewJSON(values),
	})
}

func (extension) Update(ctx context.Context, allocation *models.Allocation, values fields.Values) error {
	request, err := requestOf(ctx, allocation)
	if err != nil {
		return err
	}

	// The answers to deleted fields stay.
	answers := maps.Clone(request.Answers.V)
	maps.Copy(answers, values)

	return model.Update(ctx, &request, db.Values{"answers": db.NewJSON(answers)})
}

func (e extension) Values(ctx context.Context, allocation *models.Allocation) (fields.Values, error) {
	definitions, err := e.Fields(ctx, allocation.ResourceID)
	if err != nil {
		return nil, err
	}
	request, err := requestOf(ctx, allocation)
	if err != nil {
		return nil, err
	}

	// Validating restores the types, because JSON numbers come back as float64. An old answer that breaks a newer rule is still shown.
	values, _, err := fields.Validate(ctx, "", definitions, request.Answers.V)

	return values, err
}

func (extension) Provision(context.Context, *models.Allocation) error { return nil }

func (extension) Deprovision(context.Context, *models.Allocation) error { return nil }

func requestOf(ctx context.Context, allocation *models.Allocation) (Request, error) {
	return model.Query[Request]().WhereEq("allocation_id", allocation.ID).First(ctx)
}
