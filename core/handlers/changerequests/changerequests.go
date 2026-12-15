// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package changerequests

import (
	"errors"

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
}

type row struct {
	ID         int64                `json:"id"`
	Status     models.ChangeStatus  `json:"status"`
	Reason     string               `json:"reason"`
	Requester  string               `json:"requester"`
	Allocation allocations.Row      `json:"allocation"`
	Changes    []allocations.Change `json:"changes"`
}

func Index(r *web.Request) *web.Response {
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
	query := model.Query[models.ChangeRequest]().
		WhereHas("allocation", models.AllocationsVisibleTo(models.CurrentUser(r))).
		With("requester", "allocation.project").
		OrderByDesc("id")
	if filter.Status != "" {
		query = query.WhereEq("status", filter.Status)
	}
	page, err := query.Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}

	subjects := make([]models.Allocation, 0, len(page.Items()))
	for _, change := range page.Items() {
		subjects = append(subjects, *change.Allocation)
	}
	listed, err := allocations.Rows(r, subjects)
	if err != nil {
		return web.Fail(err)
	}
	rows := make([]row, 0, len(listed))
	for i, change := range page.Items() {
		changes, err := allocations.Changes(r, &change, change.Allocation)
		if err != nil {
			return web.Fail(err)
		}
		rows = append(rows, row{change.ID, change.Status, change.Reason, change.Requester.Name, listed[i], changes})
	}
	next := 0

	return inertia.Render("ChangeRequests/Index", inertia.Props{
		"changeRequests": page.Map(func(models.ChangeRequest) row {
			next++

			return rows[next-1]
		}),
		"filters":  filter,
		"statuses": models.ChangeStatuses,
	})
}

func Create(r *web.Request) *web.Response {
	allocation, err := visible(r)
	if err != nil {
		return web.Fail(err)
	}
	if allocation.Status != models.Active {
		return web.RedirectRoute("allocations.show", "allocation", &allocation)
	}
	rows, err := allocations.Rows(r, []models.Allocation{allocation})
	if err != nil {
		return web.Fail(err)
	}

	definitions, values := []fields.Field{}, fields.Values{}
	if extension := plugin.From(r).Extension(&allocation); extension != nil {
		if definitions, err = extension.Fields(r); err != nil {
			return web.Fail(err)
		}
		if values, err = extension.Values(r, &allocation); err != nil {
			return web.Fail(err)
		}
	}

	return inertia.Render("ChangeRequests/Create", inertia.Props{
		"allocation": rows[0],
		"fields":     definitions,
		"values":     fields.Input(definitions, values),
	})
}

type newChange struct {
	Reason    string         `json:"reason"`
	EndsOn    *date.Date     `json:"ends_on"`
	Extension map[string]any `json:"extension"`
}

func (f *newChange) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Reason, rule.Required, rule.Max(5000)),
		rule.Field(&f.EndsOn, rule.AfterToday).Label("end date"),
	)
}

func Store(r *web.Request) *web.Response {
	allocation, err := visible(r)
	if err != nil {
		return web.Fail(err)
	}
	values := fields.Values{}
	form, err := forms.Validate(r, func(form newChange) (validation.Errors, error) {
		extension := plugin.From(r).Extension(&allocation)
		if extension == nil {
			return nil, nil
		}
		definitions, err := extension.Fields(r)
		if err != nil {
			return nil, err
		}
		validated, invalid, err := fields.Validate(r, "extension", definitions, form.Extension)
		values = validated

		return invalid, err
	})
	if err != nil {
		return web.Fail(err)
	}

	err = allocations.RequestChange(r, &models.ChangeRequest{
		AllocationID: allocation.ID,
		RequesterID:  models.CurrentUser(r).ID,
		Reason:       form.Reason,
		EndsOn:       form.EndsOn,
		Extension:    db.NewJSON(map[string]any(values)),
	})
	if rejection, ok := errors.AsType[plugin.Rejection](err); ok {
		return web.Invalid("change", rejection.Reason)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("allocations.show", "allocation", &allocation)
}

func visible(r *web.Request) (models.Allocation, error) {
	allocation, err := model.FromRoute[models.Allocation](r, "allocation")
	if err != nil {
		return allocation, err
	}

	return allocation, auth.Authorize(r, models.ViewAllocation(&allocation))
}
