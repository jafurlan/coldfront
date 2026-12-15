// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/discussions"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/handlers/forms"
	"coldfront.dev/core/live"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/tenants"
	"coldfront.dev/core/usage"
)

type filters struct {
	Status string `json:"status"`
	// Field and Value filter on one custom field.
	Field string `json:"field"`
	Value string `json:"value"`
	Tag   int64  `json:"tag"`
}

func Index(r *web.Request) *web.Response {
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
	custom, err := fields.Custom(r, "allocation")
	if err != nil {
		return web.Fail(err)
	}

	query := model.Query[models.Allocation]().Scope(models.AllocationsVisibleTo(models.CurrentUser(r)))
	if filter.Status != "" {
		query = query.WhereEq("status", filter.Status)
	}
	// Unknown names are ignored, because the name becomes part of a JSON path.
	if i := slices.IndexFunc(custom, func(f fields.Field) bool { return f.Name == filter.Field }); i >= 0 && filter.Value != "" {
		values, invalid, err := fields.Validate(r, "filter", custom[i:i+1], map[string]any{filter.Field: filter.Value})
		if err != nil {
			return web.Fail(err)
		}
		if len(invalid) > 0 {
			return web.InvalidErrors(invalid)
		}
		query = query.WhereEq("custom_fields->"+filter.Field, values[filter.Field])
	}

	if filter.Tag != 0 {
		query = query.WhereRelationEq("tags", "id", filter.Tag)
	}
	tags, err := model.Query[models.Tag]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	page, err := query.With("project", "tags").OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	if err := allocations.LoadResources(r, page.Items()); err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Allocations/Index", live.Props(live.Anything(), inertia.Props{
		"allocations":  page.Map(func(a models.Allocation) allocations.Row { return allocations.NewRow(r, a) }),
		"filters":      filter,
		"statuses":     models.Statuses,
		"customFields": custom,
		"tags":         tags,
	}))
}

type offer struct {
	plugin.Offer
	// Projects lists the projects that may request a reserved resource, and is nil for the others. It is a pointer because pages get a nil slice as an empty list.
	Projects *[]int64       `json:"projects"`
	Fields   []fields.Field `json:"fields"`
}

type resourceChoice struct {
	Type   string  `json:"type"`
	Label  string  `json:"label"`
	Offers []offer `json:"offers"`
}

func Create(r *web.Request) *web.Response {
	projects, err := model.Query[models.Project]().
		Scope(models.ProjectsVisibleTo(models.CurrentUser(r))).
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	reserved, err := tenants.Reserved(r)
	if err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}
	eligible := func(resource tenants.Resource) *[]int64 {
		tenant, ok := reserved[resource]
		if !ok {
			return nil
		}
		ids := []int64{}
		for _, project := range projects {
			if tree.Within(project.TenantID, tenant) {
				ids = append(ids, project.ID)
			}
		}

		return &ids
	}

	var choices []resourceChoice
	for _, resource := range plugin.From(r).ResourceTypes() {
		available, err := resource.Offers(r)
		if err != nil {
			return web.Fail(fmt.Errorf("listing %s resources: %w", resource.Name(), err))
		}
		offers := make([]offer, len(available))
		for i, choice := range available {
			definitions, err := resource.Extension.Fields(r, choice.ID)
			if err != nil {
				return web.Fail(err)
			}
			offers[i] = offer{choice, eligible(tenants.Resource{Type: resource.Name(), ID: choice.ID}), definitions}
		}
		choices = append(choices, resourceChoice{resource.Name(), resource.Label, offers})
	}
	custom, err := fields.Custom(r, "allocation")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Allocations/Create", inertia.Props{
		"projects":     projects,
		"resources":    choices,
		"customFields": custom,
	})
}

type newAllocation struct {
	ProjectID     int64          `json:"project_id"`
	ResourceType  string         `json:"resource_type"`
	ResourceID    int64          `json:"resource_id"`
	Justification string         `json:"justification"`
	EndsOn        *date.Date     `json:"ends_on"`
	CustomFields  map[string]any `json:"custom_fields"`
	Extension     map[string]any `json:"extension"`
}

func (f *newAllocation) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ProjectID, rule.Required).Label("project"),
		rule.Field(&f.ResourceType, rule.Required),
		rule.Field(&f.ResourceID, rule.Required).Label("resource"),
		rule.Field(&f.Justification, rule.Required, rule.Max(5000)),
		rule.Field(&f.EndsOn, rule.AfterToday).Label("end date"),
	)
}

func Store(r *web.Request) *web.Response {
	var custom, extension fields.Values
	form, err := forms.Validate(r, func(form newAllocation) (validation.Errors, error) {
		definitions, err := fields.Custom(r, "allocation")
		if err != nil {
			return nil, err
		}
		values, invalid, err := fields.Validate(r, "custom_fields", definitions, form.CustomFields)
		if err != nil {
			return nil, err
		}
		custom = values

		resource, ok := plugin.From(r).Resource(form.ResourceType)
		if !ok {
			invalid.Add("resource_type", "Choose a resource.")

			return invalid, nil
		}
		offers, err := resource.Offers(r)
		if err != nil {
			return nil, err
		}
		if !slices.ContainsFunc(offers, func(offer plugin.Offer) bool { return offer.ID == form.ResourceID }) {
			invalid.Add("resource_id", "That resource can't be requested.")
		}
		if definitions, err = resource.Extension.Fields(r, form.ResourceID); err != nil {
			return nil, err
		}
		values, failed, err := fields.Validate(r, "extension", definitions, form.Extension)
		if err != nil {
			return nil, err
		}
		extension = values
		invalid = append(invalid, failed...)

		return invalid, nil
	})
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.ViewProject(&models.Project{ID: form.ProjectID})); err != nil {
		return web.Fail(err)
	}

	allocation := models.Allocation{
		ProjectID:     form.ProjectID,
		RequesterID:   models.CurrentUser(r).ID,
		ResourceType:  form.ResourceType,
		ResourceID:    form.ResourceID,
		Justification: form.Justification,
		EndsOn:        form.EndsOn,
		CustomFields:  db.NewJSON(map[string]any(custom)),
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := allocations.Request(ctx, &allocation, extension); err != nil {
			return err
		}

		return allocations.AnnounceRequest(ctx, models.CurrentUser(r), &allocation)
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("allocations.show", "allocation", &allocation)
}

func Show(r *web.Request) *web.Response {
	allocation, err := model.FromRoute[models.Allocation](r, "allocation")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.ViewAllocation(&allocation)); err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &allocation, "project", "requester"); err != nil {
		return web.Fail(err)
	}
	loaded := []models.Allocation{allocation}
	if err := allocations.LoadResources(r, loaded); err != nil {
		return web.Fail(err)
	}
	custom, err := fields.Custom(r, "allocation")
	if err != nil {
		return web.Fail(err)
	}
	registry := plugin.From(r)
	extension := registry.Extension(&allocation)
	definitions, err := extension.Fields(r, allocation.ResourceID)
	if err != nil {
		return web.Fail(err)
	}
	values, err := extension.Values(r, &allocation)
	if err != nil {
		return web.Fail(err)
	}
	open, err := allocations.OpenChange(r, allocation.ID)
	if err != nil {
		return web.Fail(err)
	}

	chart, err := usage.ChartOf(r, allocation)
	if err != nil {
		return web.Fail(err)
	}

	discussion, err := discussions.Of(r, &allocation)
	if err != nil {
		return web.Fail(err)
	}
	history, err := model.Query[models.AuditEntry]().
		WhereEq("subject_type", allocation.MorphName()).
		WhereEq("subject_id", allocation.ID).
		With("user").
		OrderByDesc("id").
		Limit(50).
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Allocations/Show", live.Props(live.Allocation(allocation.ID), inertia.Props{
		"allocation": allocation,
		"summary":    allocations.NewRow(r, loaded[0]),
		"details":    append(fields.Display(definitions, values), fields.Display(custom, allocation.CustomFields.V)...),
		"history":    history,
		"openChange": open,
		"usage":      chart,
		"discussion": discussion,
		"slots":      registry.Render(r, &allocation),
	}))
}
