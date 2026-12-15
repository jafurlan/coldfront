// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package resources

import (
	"fmt"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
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

	var groups []group
	for _, kind := range plugin.From(r).ResourceTypes() {
		offers, err := kind.Offers(r)
		if err != nil {
			return web.Fail(fmt.Errorf("listing %s resources: %w", kind.Name(), err))
		}
		listed := group{Type: kind.Name(), Label: kind.Label}
		for _, offer := range offers {
			listed.Resources = append(listed.Resources, resource{offer, active[count{ResourceType: kind.Name(), ResourceID: offer.ID}]})
		}
		groups = append(groups, listed)
	}

	return inertia.Render("Resources/Index", inertia.Props{"groups": groups})
}
