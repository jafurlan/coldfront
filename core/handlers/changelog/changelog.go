// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package changelog

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
)

type filters struct {
	Subject string `json:"subject"`
	Action  string `json:"action"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
	subjects, err := model.Query[models.AuditEntry]().Distinct().OrderBy("subject_type").Pluck[string](r, "subject_type")
	if err != nil {
		return web.Fail(err)
	}

	query := model.Query[models.AuditEntry]().With("user").OrderByDesc("id")
	if filter.Subject != "" {
		query = query.WhereEq("subject_type", filter.Subject)
	}
	if filter.Action != "" {
		query = query.WhereEq("action", filter.Action)
	}
	entries, err := query.Paginate(r, r.Page(25))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("ChangeLog/Index", inertia.Props{"entries": entries, "subjects": subjects, "filters": filter})
}
