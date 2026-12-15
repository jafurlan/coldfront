// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package catalog

import (
	"context"
	"slices"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

func index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	resources, err := model.Query[Resource]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/catalog/Catalog", inertia.Props{"resources": resources})
}

type resourceForm struct {
	Name        string  `json:"name"`
	Description *string `json:"description"`
	// Available is only on the form for an existing resource.
	Available bool `json:"available"`

	resource Resource
}

func (f *resourceForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100), model.Unique[Resource]().Ignore(f.resource)),
		rule.Field(&f.Description, rule.Max(200)),
	)
}

func store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[resourceForm]()
	if err != nil {
		return web.Fail(err)
	}
	// People can't request it until an administrator has added its questions and offers it.
	resource := Resource{Name: form.Name, Description: form.Description, Fields: db.NewJSON([]fields.Field{})}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &resource) }); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("catalog.edit", "resource", &resource)
}

func edit(r *web.Request) *web.Response {
	resource, err := plugin.Administered[Resource](r, "resource")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/catalog/Edit", inertia.Props{"resource": resource})
}

func update(r *web.Request) *web.Response {
	resource, err := plugin.Administered[Resource](r, "resource")
	if err != nil {
		return web.Fail(err)
	}
	form := resourceForm{resource: resource}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}
	values := db.Values{"name": form.Name, "description": form.Description, "available": form.Available}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Update(ctx, &resource, values) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func destroy(r *web.Request) *web.Response {
	resource, err := plugin.Administered[Resource](r, "resource")
	if err != nil {
		return web.Fail(err)
	}
	if err := plugin.DeleteResource(r, &resource); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("catalog.index")
}

type newField struct {
	fields.Definition
	Help string `json:"help"`

	taken []fields.Field
}

func (f *newField) Rules() validation.Rules {
	unique := rule.Func(func(_ context.Context, field validation.Field) error {
		if slices.ContainsFunc(f.taken, named(field.String())) {
			return field.Fail("This resource already has a field with that name.")
		}

		return nil
	})

	return validation.For(f, append(f.Constraints(unique), rule.Field(&f.Help, rule.Max(200)))...)
}

func storeField(r *web.Request) *web.Response {
	resource, err := plugin.Administered[Resource](r, "resource")
	if err != nil {
		return web.Fail(err)
	}
	form := newField{taken: resource.Fields.V}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}
	field := form.Field()
	field.Help = form.Help

	return redefine(r, resource.ID, func(definitions []fields.Field) ([]fields.Field, error) {
		if slices.ContainsFunc(definitions, named(field.Name)) {
			return nil, plugin.Reject("Another administrator just added a field with that name.")
		}

		return append(definitions, field), nil
	})
}

// destroyField keeps the answers that allocations have, which no page shows.
func destroyField(r *web.Request) *web.Response {
	resource, err := plugin.Administered[Resource](r, "resource")
	if err != nil {
		return web.Fail(err)
	}

	return redefine(r, resource.ID, func(definitions []fields.Field) ([]fields.Field, error) {
		return slices.DeleteFunc(definitions, named(r.PathValue("field"))), nil
	})
}

// redefine locks the resource, so two administrators can't overwrite each other's fields.
func redefine(r *web.Request, id int64, change func([]fields.Field) ([]fields.Field, error)) *web.Response {
	err := db.Transaction(r, func(ctx context.Context) error {
		resource, err := model.Query[Resource]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		definitions, err := change(resource.Fields.V)
		if err != nil {
			return err
		}

		return model.Update(ctx, &resource, db.Values{"fields": db.NewJSON(definitions)})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func named(name string) func(fields.Field) bool {
	return func(field fields.Field) bool { return field.Name == name }
}
