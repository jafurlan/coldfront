// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package allocationsummary is a ColdFront plugin that sums up a project's allocations on its page.
package allocationsummary

import (
	"context"
	"embed"
	"fmt"
	"io/fs"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/routing"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type summary struct{}

func New() plugin.Plugin {
	return summary{}
}

func (summary) Register(app *laravel.Registrar) error {
	dist, err := fs.Sub(files, "dist")
	if err != nil {
		return err
	}

	app.Migrations(migrations...)
	app.Assets("allocation-summary", dist)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			route.Get("/allocation-summary/settings", editSettings).Name("allocation-summary.settings.edit")
			route.Put("/allocation-summary/settings", updateSettings).Name("allocation-summary.settings.update")
		})
	})

	return nil
}

func (summary) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:       "allocation-summary",
		Label:      "Allocation summary",
		Script:     "plugin.js",
		Stylesheet: "plugin.css",
		Nav:        []plugin.NavItem{{Label: "Settings", Route: "allocation-summary.settings.edit", AdminOnly: true}},
		Slots: []plugin.Slot{
			plugin.OnProject(plugin.Aside, card),
			plugin.OnProject(plugin.Alerts, alert),
		},
	}
}

type statusCount struct {
	Status models.Status `json:"status"`
	Count  int           `json:"count"`
}

func card(ctx context.Context, project *models.Project) (*plugin.Component, error) {
	current, err := settings(ctx)
	if err != nil {
		return nil, err
	}

	counts, total := []statusCount{}, 0
	for _, status := range models.Statuses {
		if closed := status == models.Denied || status == models.Revoked; closed && !current.ShowClosed {
			continue
		}
		count, err := model.Query[models.Allocation]().WhereEq("project_id", project.ID).WhereEq("status", status).Count(ctx)
		if err != nil {
			return nil, err
		}
		if count > 0 {
			counts = append(counts, statusCount{status, int(count)})
			total += int(count)
		}
	}

	return &plugin.Component{Name: "plugins/allocation-summary/Summary", Props: map[string]any{
		"counts": counts,
		"total":  total,
	}}, nil
}

// alert uses ColdFront's own Notice component, so it works even when the plugin's script doesn't load.
func alert(ctx context.Context, project *models.Project) (*plugin.Component, error) {
	current, err := settings(ctx)
	if err != nil || !current.AlertOnExpiring {
		return nil, err
	}
	ending, err := model.Query[models.Allocation]().
		WhereEq("project_id", project.ID).
		WhereEq("status", models.Active).
		Where("ends_on", "<=", date.Today(ctx).AddDays(int(current.ExpiringDays))).
		Count(ctx)
	if err != nil || ending == 0 {
		return nil, err
	}

	title := "1 allocation ends soon"
	if ending > 1 {
		title = fmt.Sprintf("%d allocations end soon", ending)
	}

	return &plugin.Component{Name: "ui/Notice", Props: map[string]any{
		"tone":    "warning",
		"title":   title,
		"message": fmt.Sprintf("The end date is within %d days or has passed.", current.ExpiringDays),
	}}, nil
}
