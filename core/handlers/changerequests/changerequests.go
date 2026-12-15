// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package changerequests

import (
	"context"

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
	"coldfront.dev/core/live"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type filters struct {
	Status string `json:"status"`
}

type row struct {
	models.ChangeRequest
	Allocation allocations.Row `json:"allocation"`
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
	if err := allocations.LoadResources(r, subjects); err != nil {
		return web.Fail(err)
	}
	rows := map[int64]allocations.Row{}
	for _, allocation := range subjects {
		rows[allocation.ID] = allocations.NewRow(r, allocation)
	}

	return inertia.Render("ChangeRequests/Index", live.Props(live.Anything(), inertia.Props{
		"changeRequests": page.Map(func(change models.ChangeRequest) row { return row{change, rows[change.AllocationID]} }),
		"filters":        filter,
		"statuses":       models.ChangeStatuses,
	}))
}

type createQuery struct {
	Renew bool `json:"renew"`
}

func Create(r *web.Request) *web.Response {
	allocation, err := visible(r)
	if err != nil {
		return web.Fail(err)
	}
	if allocation.Status != models.Active {
		return web.RedirectRoute("allocations.show", "allocation", &allocation)
	}
	if err := model.Load(r, &allocation, "project"); err != nil {
		return web.Fail(err)
	}
	loaded := []models.Allocation{allocation}
	if err := allocations.LoadResources(r, loaded); err != nil {
		return web.Fail(err)
	}
	extension := plugin.From(r).Extension(&allocation)
	definitions, err := extension.Fields(r, allocation.ResourceID)
	if err != nil {
		return web.Fail(err)
	}
	values, err := extension.Values(r, &allocation)
	if err != nil {
		return web.Fail(err)
	}

	query, err := r.Query[createQuery]()
	if err != nil {
		return web.Fail(err)
	}
	endsOn := allocation.EndsOn
	if query.Renew && endsOn != nil {
		endsOn = new(endsOn.AddYears(1))
	}

	return inertia.Render("ChangeRequests/Create", inertia.Props{
		"renew":      query.Renew,
		"endsOn":     endsOn,
		"allocation": allocations.NewRow(r, loaded[0]),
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
	var values fields.Values
	form, err := forms.Validate(r, func(form newChange) (invalid validation.Errors, err error) {
		definitions, err := plugin.From(r).Extension(&allocation).Fields(r, allocation.ResourceID)
		if err != nil {
			return nil, err
		}
		values, invalid, err = fields.Validate(r, "extension", definitions, form.Extension)

		return invalid, err
	})
	if err != nil {
		return web.Fail(err)
	}

	change := models.ChangeRequest{
		AllocationID: allocation.ID,
		RequesterID:  models.CurrentUser(r).ID,
		Reason:       form.Reason,
		EndsOn:       form.EndsOn,
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		if err := allocations.RequestChange(ctx, &change, values); err != nil {
			return err
		}

		return allocations.AnnounceChange(ctx, models.CurrentUser(r), &allocation, &change)
	})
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
