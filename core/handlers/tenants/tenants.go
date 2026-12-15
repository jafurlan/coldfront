// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package tenants

import (
	"context"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/tenants"
)

type tenantForm struct {
	Name     string `json:"name"`
	ParentID *int64 `json:"parent_id"`
}

func (f *tenantForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100)),
		rule.Field(&f.ParentID, model.Exists[models.Tenant]("id")).Label("parent"),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r, "managers")
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Tenants/Index", inertia.Props{"tenants": tree})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[tenantForm]()
	if err != nil {
		return web.Fail(err)
	}
	tenant := models.Tenant{Name: form.Name, ParentID: form.ParentID}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &tenant) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Edit(r *web.Request) *web.Response {
	tenant, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &tenant, "managers"); err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}
	parents := tenants.Tree{}
	for _, node := range tree {
		if !tree.Within(&node.ID, tenant.ID) {
			parents = append(parents, node)
		}
	}

	return inertia.Render("Tenants/Edit", inertia.Props{"tenant": tenant, "parents": parents})
}

func Update(r *web.Request) *web.Response {
	tenant, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[tenantForm]()
	if err != nil {
		return web.Fail(err)
	}
	tree, err := tenants.Load(r)
	if err != nil {
		return web.Fail(err)
	}
	if tree.Within(form.ParentID, tenant.ID) {
		return web.Invalid("parent_id", "A tenant can't be below itself.")
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		return model.Update(ctx, &tenant, db.Values{"name": form.Name, "parent_id": form.ParentID})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("tenants.index")
}

func Destroy(r *web.Request) *web.Response {
	tenant, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	children, err := model.Query[models.Tenant]().WhereEq("parent_id", tenant.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	projects, err := model.Query[models.Project]().WhereEq("tenant_id", tenant.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	resources, err := model.Query[models.ResourceTenant]().WhereEq("tenant_id", tenant.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if children || projects || resources {
		return web.Fail(plugin.Reject("Move this tenant's projects, resources and lower tenants first."))
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &tenant) }); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("tenants.index")
}

func administered(r *web.Request) (models.Tenant, error) {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return models.Tenant{}, err
	}

	return model.FromRoute[models.Tenant](r, "tenant")
}

type newManager struct {
	Email string `json:"email"`
}

func (f *newManager) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Email, rule.Required, rule.Email))
}

func StoreManager(r *web.Request) *web.Response {
	tenant, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newManager]()
	if err != nil {
		return web.Fail(err)
	}
	user, err := model.Query[models.User]().WhereRaw("lower(email) = ?", strings.ToLower(form.Email)).First(r)
	if db.IsNotFound(err) {
		return web.Invalid("email", "No user has that email address.")
	}
	if err != nil {
		return web.Fail(err)
	}
	manages, err := model.Related[models.User](&tenant, "managers").WhereEq("id", user.ID).Exists(r)
	if err != nil {
		return web.Fail(err)
	}
	if manages {
		return web.Invalid("email", "That user already manages this tenant.")
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := model.Attach(ctx, &tenant, "managers", user.ID); err != nil {
			return err
		}

		return audit.Record(ctx, tenant, "updated", []model.Change{{Column: "manager", New: user.Email}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func DestroyManager(r *web.Request) *web.Response {
	tenant, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	user, err := model.FromRoute[models.User](r, "manager")
	if err != nil {
		return web.Fail(err)
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		removed, err := model.Detach(ctx, &tenant, "managers", user.ID)
		if err != nil || removed == 0 {
			return err
		}

		return audit.Record(ctx, tenant, "updated", []model.Change{{Column: "manager", Old: user.Email}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
