// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package projects

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/handlers/forms"
	"coldfront.dev/core/live"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type projectForm struct {
	Name         string         `json:"name"`
	Description  *string        `json:"description"`
	CustomFields map[string]any `json:"custom_fields"`
}

func (f *projectForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Description, rule.Max(2000)),
	)
}

// validate returns the form with its custom fields converted to their stored types.
func validate(r *web.Request) (projectForm, error) {
	var custom fields.Values
	form, err := forms.Validate(r, func(form projectForm) (invalid validation.Errors, err error) {
		definitions, err := fields.Custom(r, "project")
		if err != nil {
			return nil, err
		}
		custom, invalid, err = fields.Validate(r, "custom_fields", definitions, form.CustomFields)

		return invalid, err
	})
	form.CustomFields = custom

	return form, err
}

func Index(r *web.Request) *web.Response {
	projects, err := model.Query[models.Project]().
		Scope(models.ProjectsVisibleTo(models.CurrentUser(r))).
		With("owner").
		WithCount("allocations").
		OrderBy("name").OrderBy("id").
		Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Projects/Index", inertia.Props{"projects": projects})
}

func Create(r *web.Request) *web.Response {
	custom, err := fields.Custom(r, "project")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Projects/Form", inertia.Props{"project": nil, "customFields": custom})
}

func Store(r *web.Request) *web.Response {
	form, err := validate(r)
	if err != nil {
		return web.Fail(err)
	}

	project := models.Project{
		OwnerID:      models.CurrentUser(r).ID,
		Name:         form.Name,
		Description:  form.Description,
		CustomFields: db.NewJSON(form.CustomFields),
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &project) }); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("projects.show", "project", &project)
}

func Show(r *web.Request) *web.Response {
	project, err := model.FromRoute[models.Project](r, "project")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.ViewProject(&project)); err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &project, "owner", "members", "allocations"); err != nil {
		return web.Fail(err)
	}
	if err := allocations.LoadResources(r, project.Allocations); err != nil {
		return web.Fail(err)
	}
	rows := make([]allocations.Row, len(project.Allocations))
	for i, allocation := range project.Allocations {
		rows[i] = allocations.NewRow(r, allocation)
	}
	custom, err := fields.Custom(r, "project")
	if err != nil {
		return web.Fail(err)
	}
	canUpdate, err := auth.Can(r, models.UpdateProject(&project))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Projects/Show", live.Props(live.Project(project.ID), inertia.Props{
		"project":     project,
		"allocations": rows,
		"details":     fields.Display(custom, project.CustomFields.V),
		"slots":       plugin.From(r).Render(r, &project),
		"canUpdate":   canUpdate,
	}))
}

func Edit(r *web.Request) *web.Response {
	project, err := editable(r)
	if err != nil {
		return web.Fail(err)
	}
	custom, err := fields.Custom(r, "project")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Projects/Form", inertia.Props{"project": project, "customFields": custom})
}

func Update(r *web.Request) *web.Response {
	project, err := editable(r)
	if err != nil {
		return web.Fail(err)
	}
	form, err := validate(r)
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		return model.Update(ctx, &project, db.Values{
			"name":          form.Name,
			"description":   form.Description,
			"custom_fields": db.NewJSON(form.CustomFields),
		})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("projects.show", "project", &project)
}

func editable(r *web.Request) (models.Project, error) {
	project, err := model.FromRoute[models.Project](r, "project")
	if err != nil {
		return project, err
	}

	return project, auth.Authorize(r, models.UpdateProject(&project))
}
