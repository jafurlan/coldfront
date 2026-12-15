// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package resources

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/tenants"
)

type group struct {
	Type      string     `json:"type"`
	Label     string     `json:"label"`
	Resources []resource `json:"resources"`
}

type resource struct {
	plugin.Offer
	// Active counts the active allocations that the user can see.
	Active int `json:"active"`
	// TenantID is the tenant that the resource is reserved for.
	TenantID *int64 `json:"tenant_id"`
}

type count struct {
	ResourceType string `json:"resource_type"`
	ResourceID   int64  `json:"resource_id"`
	Total        int    `json:"total"`
}

func Index(r *web.Request) *web.Response {
	counts, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(models.CurrentUser(r))).
		WhereEq("status", models.Active).
		GroupBy("resource_type", "resource_id").
		Select("resource_type", "resource_id").
		SelectRaw("count(*) as total").
		Get[count](r)
	if err != nil {
		return web.Fail(err)
	}
	active := map[count]int{}
	for _, row := range counts {
		active[count{ResourceType: row.ResourceType, ResourceID: row.ResourceID}] = row.Total
	}

	reserved, err := tenants.Reserved(r)
	if err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}

	var groups []group
	for _, kind := range plugin.From(r).ResourceTypes() {
		offers, err := kind.Offers(r)
		if err != nil {
			return web.Fail(fmt.Errorf("listing %s resources: %w", kind.Name(), err))
		}
		listed := group{Type: kind.Name(), Label: kind.Label}
		for _, offer := range offers {
			row := resource{Offer: offer, Active: active[count{ResourceType: kind.Name(), ResourceID: offer.ID}]}
			if tenant, ok := reserved[tenants.Resource{Type: kind.Name(), ID: offer.ID}]; ok {
				row.TenantID = &tenant
			}
			listed.Resources = append(listed.Resources, row)
		}
		groups = append(groups, listed)
	}

	return inertia.Render("Resources/Index", inertia.Props{"groups": groups, "tenants": tree})
}

type reservation struct {
	TenantID *int64 `json:"tenant_id"`
}

func (f *reservation) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.TenantID, model.Exists[models.Tenant]("id")).Label("tenant"))
}

// Reserve limits who may request a resource. Allocations that exist already stay.
func Reserve(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	id, err := r.PathInt("resource")
	if err != nil {
		return web.Fail(err)
	}
	kind, ok := plugin.From(r).Resource(r.PathValue("type"))
	if !ok {
		return web.Fail(auth.DenyAsNotFound())
	}
	offers, err := kind.Offers(r)
	if err != nil {
		return web.Fail(err)
	}
	if !slices.ContainsFunc(offers, func(offer plugin.Offer) bool { return offer.ID == id }) {
		return web.Fail(auth.DenyAsNotFound())
	}
	form, err := r.Validate[reservation]()
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		key := db.Values{"resource_type": kind.Name(), "resource_id": id}
		if form.TenantID != nil {
			_, _, err := model.UpdateOrCreate[models.ResourceTenant](ctx, key, db.Values{"tenant_id": *form.TenantID})

			return err
		}
		current, err := model.Query[models.ResourceTenant]().WhereEq("resource_type", kind.Name()).WhereEq("resource_id", id).First(ctx)
		if db.IsNotFound(err) {
			return nil
		}
		if err != nil {
			return err
		}

		return model.Delete(ctx, &current)
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
