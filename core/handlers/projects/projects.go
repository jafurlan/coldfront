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
	"coldfront.dev/core/discussions"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/handlers/forms"
	"coldfront.dev/core/live"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/tenants"
)

type projectForm struct {
	Name         string         `json:"name"`
	Description  *string        `json:"description"`
	TenantID     *int64         `json:"tenant_id"`
	GroupID      *int64         `json:"group_id"`
	CustomFields map[string]any `json:"custom_fields"`
}

func (f *projectForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.Description, rule.Max(2000)),
		rule.Field(&f.TenantID, model.Exists[models.Tenant]("id")).Label("tenant"),
		rule.Field(&f.GroupID, model.Exists[models.Group]("id")).Label("group"),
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

type filters struct {
	Tenant int64 `json:"tenant"`
	Tag    int64 `json:"tag"`
}

type row struct {
	models.Project
	Tenant string `json:"tenant"`
}

func Index(r *web.Request) *web.Response {
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
	query := model.Query[models.Project]().Scope(models.ProjectsVisibleTo(models.CurrentUser(r)))
	if filter.Tenant != 0 {
		query = query.Scope(models.ProjectsOfTenant(filter.Tenant))
	}
	if filter.Tag != 0 {
		query = query.WhereRelationEq("tags", "id", filter.Tag)
	}
	projects, err := query.
		With("owner", "tags").
		WithCount("allocations").
		OrderBy("name").OrderBy("id").
		Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}
	tags, err := model.Query[models.Tag]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Projects/Index", inertia.Props{
		"projects": projects.Map(func(project models.Project) row { return row{project, tree.Path(project.TenantID)} }),
		"filters":  filter,
		"tenants":  tree,
		"tags":     tags,
	})
}

// render shows the page that creates and edits projects. Only administrators choose the tenant and the group, because they decide what the project may request and whose files it can reach.
func render(r *web.Request, project *models.Project) *web.Response {
	custom, err := fields.Custom(r, "project")
	if err != nil {
		return web.Fail(err)
	}
	var tree tenants.Tree
	var groups []models.Group
	if models.CurrentUser(r).IsAdmin {
		if groups, err = model.Query[models.Group]().OrderBy("name").Get(r); err != nil {
			return web.Fail(err)
		}
		if tree, err = tenants.Load(r); err != nil {
			return web.Fail(err)
		}
	}

	return inertia.Render("Projects/Form", inertia.Props{"project": project, "customFields": custom, "tenants": tree, "groups": groups})
}

func Create(r *web.Request) *web.Response { return render(r, nil) }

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
	if models.CurrentUser(r).IsAdmin {
		project.TenantID, project.GroupID = form.TenantID, form.GroupID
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
	if err := model.Load(r, &project, "owner", "members", "group", "allocations"); err != nil {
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

	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}
	discussion, err := discussions.Of(r, &project)
	if err != nil {
		return web.Fail(err)
	}
	invitations := []models.ProjectInvitation{}
	if canUpdate {
		invitations, err = model.Query[models.ProjectInvitation]().WhereEq("project_id", project.ID).WhereNull("accepted_at").OrderBy("email").Get(r)
		if err != nil {
			return web.Fail(err)
		}
	}

	return inertia.Render("Projects/Show", live.Props(live.Project(project.ID), inertia.Props{
		"project":     project,
		"allocations": rows,
		"details":     fields.Display(custom, project.CustomFields.V),
		"slots":       plugin.From(r).Render(r, &project),
		"canUpdate":   canUpdate,
		"tenant":      tree.Path(project.TenantID),
		"discussion":  discussion,
		"invitations": invitations,
	}))
}

func Edit(r *web.Request) *web.Response {
	project, err := editable(r)
	if err != nil {
		return web.Fail(err)
	}
	return render(r, &project)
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

	values := db.Values{"name": form.Name, "description": form.Description, "custom_fields": db.NewJSON(form.CustomFields)}
	if models.CurrentUser(r).IsAdmin {
		values["tenant_id"], values["group_id"] = form.TenantID, form.GroupID
	}
	err = db.Transaction(r, func(ctx context.Context) error { return model.Update(ctx, &project, values) })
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
