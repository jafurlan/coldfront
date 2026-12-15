// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package tags

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	tags, err := model.Query[models.Tag]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Tags/Index", inertia.Props{"tags": tags, "colors": models.TagColors})
}

type newTag struct {
	Name  string `json:"name"`
	Color string `json:"color"`
}

func (f *newTag) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(40), model.Unique[models.Tag]()),
		rule.Field(&f.Color, rule.Required, rule.In(models.TagColors...)),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newTag]()
	if err != nil {
		return web.Fail(err)
	}
	tag := models.Tag{Name: form.Name, Color: form.Color}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &tag) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	tag, err := model.FromRoute[models.Tag](r, "tag")
	if err != nil {
		return web.Fail(err)
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &tag) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

type chosen struct {
	TagIDs []int64 `json:"tag_ids"`
}

// Assign replaces the tags of a record of any type.
func Assign(r *web.Request) *web.Response {
	id, err := r.PathInt("record")
	if err != nil {
		return web.Fail(err)
	}
	subject, err := model.FindMorph[models.Subject](r, r.PathValue("type"), id)
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, subject.AuthorizeTag); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[chosen]()
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		tags, err := model.FindMany[models.Tag](ctx, form.TagIDs)
		if err != nil {
			return err
		}
		names, ids := map[int64]string{}, make([]int64, 0, len(tags))
		for _, tag := range tags {
			ids, names[tag.ID] = append(ids, tag.ID), tag.Name
		}
		changes, err := subject.SyncTags(ctx, ids)
		if err != nil || len(changes.Attached)+len(changes.Detached) == 0 {
			return err
		}
		removed, err := model.Query[models.Tag]().WhereIn("id", changes.Detached).OrderBy("name").Pluck[string](ctx, "name")
		if err != nil {
			return err
		}
		added := []string{}
		for _, id := range changes.Attached {
			added = append(added, names[id])
		}

		return audit.RecordOn(ctx, subject.MorphName(), id, "updated", []model.Change{{Column: "tags", Old: removed, New: added}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
