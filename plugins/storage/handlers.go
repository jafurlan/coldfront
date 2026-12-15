// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package storage

import (
	"context"
	"fmt"
	"path"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type systemForm struct {
	Name     string `json:"name"`
	RootPath string `json:"root_path"`
	Capacity string `json:"capacity"`

	system Resource
}

func (f *systemForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(100), model.Unique[Resource]().Ignore(f.system)),
		rule.Field(&f.RootPath, rule.Required, rule.Max(255), rule.Regex(`^/`).Message("The path must start with a slash.")).Label("path"),
		rule.Field(&f.Capacity, rule.Required, fields.Size),
	)
}

func (f *systemForm) wanted() (Resource, error) {
	capacity, err := fields.ParseBytes(f.Capacity)

	return Resource{Name: f.Name, RootPath: path.Clean(f.RootPath), CapacityBytes: capacity}, err
}

func store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[systemForm]()
	if err != nil {
		return web.Fail(err)
	}
	system, err := form.wanted()
	if err != nil {
		return web.Fail(err)
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &system) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func update(r *web.Request) *web.Response {
	system, err := plugin.Administered[Resource](r, "system")
	if err != nil {
		return web.Fail(err)
	}
	form := systemForm{system: system}
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}
	wanted, err := form.wanted()
	if err != nil {
		return web.Fail(err)
	}
	if err := change(r, system.ID, wanted); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

// change refuses a path or a capacity that would break what the system's allocations were promised.
func change(ctx context.Context, id int64, wanted Resource) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		system, err := model.Query[Resource]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		promised, err := promisedOn(ctx, id)
		if err != nil {
			return err
		}
		if promised > wanted.CapacityBytes {
			return plugin.Reject(fmt.Sprintf("%s is already promised to allocations, so the capacity can't be lower than that.", number.FileSize(promised)))
		}
		if promised > 0 && system.RootPath != wanted.RootPath {
			return plugin.Reject(fmt.Sprintf("Allocations have folders under %s, so the path can't change while they are active.", system.RootPath))
		}

		return model.Update(ctx, &system, db.Values{
			"name": wanted.Name, "root_path": wanted.RootPath, "capacity_bytes": wanted.CapacityBytes,
		})
	})
}

func destroy(r *web.Request) *web.Response {
	system, err := plugin.Administered[Resource](r, "system")
	if err != nil {
		return web.Fail(err)
	}
	if err := plugin.DeleteResource(r, &system); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
