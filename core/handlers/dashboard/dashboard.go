// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package dashboard

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/live"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/usage"
)

type request struct {
	allocations.Row
	// Change is true for a change to an active allocation and false for a new one.
	Change    bool      `json:"change"`
	Requester string    `json:"requester"`
	CreatedAt time.Time `json:"created_at"`
}

type running struct {
	allocations.Row
	Renewing  bool       `json:"renewing"`
	RunsOutOn *date.Date `json:"runs_out_on"`
}

func Show(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	active, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		WhereEq("status", models.Active).
		With("project").
		OrderBy("ends_on").OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}
	requested, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		WhereEq("status", models.Requested).
		With("project", "requester").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}
	changes, err := model.Query[models.ChangeRequest]().
		WhereHas("allocation", models.AllocationsVisibleTo(user)).
		WhereEq("status", models.ChangeRequested).
		With("requester").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := allocations.LoadResources(r, active); err != nil {
		return web.Fail(err)
	}
	if err := allocations.LoadResources(r, requested); err != nil {
		return web.Fail(err)
	}

	waiting := make([]request, 0, len(requested)+len(changes))
	for _, allocation := range requested {
		waiting = append(waiting, request{allocations.NewRow(r, allocation), false, allocation.Requester.Name, allocation.CreatedAt})
	}
	changing := map[int64]models.ChangeRequest{}
	for _, change := range changes {
		changing[change.AllocationID] = change
	}

	ids := make([]int64, len(active))
	for i, allocation := range active {
		ids[i] = allocation.ID
	}
	history, err := usage.History(r, allocations.EndingSoon, ids...)
	if err != nil {
		return web.Fail(err)
	}
	soon := date.Today(r).AddDays(allocations.EndingSoon)
	ending, runningOut := []running{}, []running{}
	for _, allocation := range active {
		row := allocations.NewRow(r, allocation)
		change, renewing := changing[allocation.ID]
		if renewing {
			waiting = append(waiting, request{row, true, change.Requester.Name, change.CreatedAt})
		}
		if allocation.EndsOn != nil && !allocation.EndsOn.After(soon) {
			ending = append(ending, running{Row: row, Renewing: renewing})
		}
		if day := usage.RunsOutOn(history[allocation.ID], allocation.EndsOn); day != nil {
			runningOut = append(runningOut, running{Row: row, Renewing: renewing, RunsOutOn: day})
		}
	}

	return inertia.Render("Dashboard", live.Props(live.Anything(), inertia.Props{
		"waiting":    waiting,
		"ending":     ending,
		"runningOut": runningOut,
		"slots":      plugin.From(r).Render(r, user),
		"charts":     inertia.Defer(charts(user)),
	}))
}
