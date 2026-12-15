// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package customfields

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
	Subject  string   `json:"subject"`
	Name     string   `json:"name"`
	Label    string   `json:"label"`
	Type     string   `json:"type"`
	Required bool     `json:"required"`
	Options  []string `json:"options"`
}

func (f *newField) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Subject, rule.Required, rule.In("project", "allocation")),
		// The name becomes part of a JSON path in queries, so it must not hold -> or brackets.
		rule.Field(&f.Name, rule.Required, rule.Max(50), rule.Regex(`^[a-z][a-z0-9_]*$`),
			model.Unique[models.CustomField]().Where("subject", f.Subject)),
		rule.Field(&f.Label, rule.Required, rule.Max(50)),
		rule.Field(&f.Type, rule.Required, rule.In(fields.Text, fields.Integer, fields.Boolean, fields.Date, fields.Select)),
		rule.Field(&f.Options, rule.When(f.Type == string(fields.Select), rule.Required), rule.Each(rule.Required, rule.Max(100), rule.Distinct)),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newField]()
	if err != nil {
		return web.Fail(err)
	}

	options := form.Options
	if options == nil || form.Type != string(fields.Select) {
		options = []string{}
	}
	field := models.CustomField{
		Subject:  form.Subject,
		Name:     form.Name,
		Label:    strings.TrimSpace(form.Label),
		Type:     form.Type,
		Required: form.Required,
		Options:  db.NewJSON(options),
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
