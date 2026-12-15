// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"fmt"
	"strconv"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/handlers/forms"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type filters struct {
	Status string `json:"status"`
	// Field and Value filter on one custom field.
	Field string `json:"field"`
	Value string `json:"value"`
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
	if filter.Value != "" {
		for _, field := range custom {
			if field.Name != filter.Field {
				continue
			}
			field.Required = false
			values, invalid, err := fields.Validate(r, "filter", []fields.Field{field}, map[string]any{field.Name: filter.Value})
			if err != nil {
				return web.Fail(err)
			}
			if len(invalid) > 0 {
				return web.InvalidErrors(invalid)
			}
			query = query.WhereEq("custom_fields->"+field.Name, values[field.Name])
		}
	}

	page, err := query.With("project").OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	rows, err := allocations.Rows(r, page.Items())
	if err != nil {
		return web.Fail(err)
	}

	next := 0
	listed := page.Map(func(models.Allocation) allocations.Row {
		next++

		return rows[next-1]
	})

	return inertia.Render("Allocations/Index", inertia.Props{
		"allocations":  listed,
		"filters":      filter,
		"statuses":     models.Statuses,
		"customFields": custom,
	})
}

type resourceChoice struct {
	Type    string          `json:"type"`
	Label   string          `json:"label"`
	Options []fields.Option `json:"options"`
	Fields  []fields.Field  `json:"fields"`
}

func Create(r *web.Request) *web.Response {
	projects, err := model.Query[models.Project]().
		Scope(models.ProjectsVisibleTo(models.CurrentUser(r))).
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}
	options := make([]fields.Option, 0, len(projects))
	for _, project := range projects {
		options = append(options, fields.Option{Value: strconv.FormatInt(project.ID, 10), Label: project.Name})
	}

	registry := plugin.From(r)
	choices := []resourceChoice{}
	for _, name := range registry.ResourceTypes() {
		resource, _ := registry.Resource(name)
		offered, err := resource.Options(r)
		if err != nil {
			return web.Fail(fmt.Errorf("listing %s resources: %w", name, err))
		}
		choice := resourceChoice{Type: name, Label: resource.Label, Options: offered, Fields: []fields.Field{}}
		if resource.Extension != nil {
			if choice.Fields, err = resource.Extension.Fields(r); err != nil {
				return web.Fail(err)
			}
		}
		choices = append(choices, choice)
	}
	custom, err := fields.Custom(r, "allocation")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Allocations/Create", inertia.Props{
		"projects":     options,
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
		offered, err := allocations.Offers(r, resource, form.ResourceID)
		if err != nil {
			return nil, err
		}
		if !offered {
			invalid.Add("resource_id", "That resource can't be requested.")
		}
		if resource.Extension != nil {
			definitions, err := resource.Extension.Fields(r)
			if err != nil {
				return nil, err
			}
			values, failed, err := fields.Validate(r, "extension", definitions, form.Extension)
			if err != nil {
				return nil, err
			}
			extension = values
			invalid = append(invalid, failed...)
		}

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
	if err := allocations.Request(r, &allocation, extension); err != nil {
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
	rows, err := allocations.Rows(r, []models.Allocation{allocation})
	if err != nil {
		return web.Fail(err)
	}
	custom, err := fields.Custom(r, "allocation")
	if err != nil {
		return web.Fail(err)
	}
	details := fields.Display(custom, allocation.CustomFields.V)

	registry := plugin.From(r)
	if extension := registry.Extension(&allocation); extension != nil {
		values, err := extension.Values(r, &allocation)
		if err != nil {
			return web.Fail(err)
		}
		definitions, err := extension.Fields(r)
		if err != nil {
			return web.Fail(err)
		}
		details = append(fields.Display(definitions, values), details...)
	}

	open, err := allocations.OpenChange(r, allocation.ID)
	if err != nil {
		return web.Fail(err)
	}
	changes := []allocations.Change{}
	if open != nil {
		if changes, err = allocations.Changes(r, open, &allocation); err != nil {
			return web.Fail(err)
		}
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

	return inertia.Render("Allocations/Show", inertia.Props{
		"allocation": allocation,
		"summary":    rows[0],
		"details":    details,
		"history":    history,
		"openChange": open,
		"changes":    changes,
		"slots":      registry.Render(r, &allocation),
	})
}
