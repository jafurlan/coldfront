// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package resources

import (
	"fmt"
	"strconv"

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
	ID      string `json:"id"`
	Name    string `json:"name"`
	Details string `json:"details"`
	// Active counts the active allocations that the user can see.
	Active int `json:"active"`
}

type count struct {
	ResourceID int64 `json:"resource_id"`
	Total      int   `json:"total"`
}

func Index(r *web.Request) *web.Response {
	registry := plugin.From(r)
	groups := []group{}
	for _, name := range registry.ResourceTypes() {
		kind, _ := registry.Resource(name)
		options, err := kind.Options(r)
		if err != nil {
			return web.Fail(fmt.Errorf("listing %s resources: %w", name, err))
		}
		counts, err := model.Query[models.Allocation]().
			Scope(models.AllocationsVisibleTo(models.CurrentUser(r))).
			WhereEq("resource_type", name).
			WhereEq("status", models.Active).
			GroupBy("resource_id").
			Select("resource_id").
			SelectRaw("count(*) as total").
			Get[count](r)
		if err != nil {
			return web.Fail(err)
		}
		active := map[string]int{}
		for _, row := range counts {
			active[strconv.FormatInt(row.ResourceID, 10)] = row.Total
		}

		listed := group{Type: name, Label: kind.Label, Resources: []resource{}}
		for _, option := range options {
			listed.Resources = append(listed.Resources, resource{option.Value, option.Label, option.Details, active[option.Value]})
		}
		groups = append(groups, listed)
	}

	return inertia.Render("Resources/Index", inertia.Props{"groups": groups})
}
