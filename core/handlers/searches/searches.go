// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package searches

import (
	"slices"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/search"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

const limit = 10

type query struct {
	Q string `json:"q"`
}

type resource struct {
	plugin.Offer
	Type  string `json:"type"`
	Label string `json:"label"`
}

func Show(r *web.Request) *web.Response {
	input, err := r.Query[query]()
	if err != nil {
		return web.Fail(err)
	}
	terms := strings.TrimSpace(input.Q)
	props := inertia.Props{
		"q": terms, "projects": []models.Project{}, "allocations": []allocations.Row{}, "resources": []resource{}, "people": []models.User{},
	}
	if terms == "" {
		return inertia.Render("Search", props)
	}

	user := models.CurrentUser(r)
	visible, err := model.Query[models.Project]().Scope(models.ProjectsVisibleTo(user)).With("owner", "members").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	var projectIDs, peopleIDs []int64
	for _, project := range visible {
		projectIDs = append(projectIDs, project.ID)
		peopleIDs = append(peopleIDs, project.OwnerID)
		for _, member := range project.Members {
			peopleIDs = append(peopleIDs, member.ID)
		}
	}

	if props["projects"], err = search.Query[models.Project](terms).WhereIn("id", projectIDs).Limit(limit).Get(r); err != nil {
		return web.Fail(err)
	}
	// Users who aren't administrators find only the people they share a project with.
	people := search.Query[models.User](terms).Limit(limit)
	if !user.IsAdmin {
		people = people.WhereIn("id", peopleIDs)
	}
	if props["people"], err = people.Get(r); err != nil {
		return web.Fail(err)
	}

	resources, err := matching(r, terms)
	if err != nil {
		return web.Fail(err)
	}
	props["resources"] = resources[:min(limit, len(resources))]

	ids, err := search.Query[models.Allocation](terms).WhereIn("project_id", projectIDs).Limit(limit).Keys(r)
	if err != nil {
		return web.Fail(err)
	}
	for _, resource := range resources {
		more, err := model.Query[models.Allocation]().
			WhereIn("project_id", projectIDs).
			WhereEq("resource_type", resource.Type).
			WhereEq("resource_id", resource.ID).
			Limit(limit).
			Pluck[int64](r, "id")
		if err != nil {
			return web.Fail(err)
		}
		for _, id := range more {
			ids = append(ids, id)
		}
	}
	found, err := model.Query[models.Allocation]().WhereIn("id", ids).With("project").OrderByDesc("id").Limit(limit).Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := allocations.LoadResources(r, found); err != nil {
		return web.Fail(err)
	}
	rows := make([]allocations.Row, len(found))
	for i, allocation := range found {
		rows[i] = allocations.NewRow(r, allocation)
	}
	props["allocations"] = rows

	return inertia.Render("Search", props)
}

// matching searches the resources that plugins offer, so a plugin needs no code for it.
func matching(r *web.Request, terms string) ([]resource, error) {
	matches := []resource{}
	for _, kind := range plugin.From(r).ResourceTypes() {
		offers, err := kind.Offers(r)
		if err != nil {
			return nil, err
		}
		for _, offer := range offers {
			if slices.ContainsFunc([]string{offer.Name, kind.Label}, func(text string) bool {
				return strings.Contains(strings.ToLower(text), strings.ToLower(terms))
			}) {
				matches = append(matches, resource{offer, kind.Name(), kind.Label})
			}
		}
	}

	return matches, nil
}
