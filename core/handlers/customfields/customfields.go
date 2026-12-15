// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package customfields

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	custom, err := model.Query[models.CustomField]().OrderBy("subject").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("CustomFields/Index", inertia.Props{"customFields": custom})
}

type newField struct {
	Subject string `json:"subject"`
	fields.Definition
}

func (f *newField) Rules() validation.Rules {
	return validation.For(f, append(
		[]validation.FieldRules{rule.Field(&f.Subject, rule.Required, rule.In("project", "allocation"))},
		f.Constraints(model.Unique[models.CustomField]().Where("subject", f.Subject))...,
	)...)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newField]()
	if err != nil {
		return web.Fail(err)
	}

	if form.Type != fields.Select {
		form.Options = nil
	}
	field := models.CustomField{
		Subject:  form.Subject,
		Name:     form.Name,
		Label:    form.Label,
		Type:     string(form.Type),
		Required: form.Required,
		Options:  db.NewJSON(form.Options),
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &field) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

// Destroy removes the definition. Records keep the values they have, which no page shows.
func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	field, err := model.FromRoute[models.CustomField](r, "field")
	if err != nil {
		return web.Fail(err)
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &field) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
