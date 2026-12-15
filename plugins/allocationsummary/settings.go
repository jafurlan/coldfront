// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocationsummary

import (
	"context"
	"fmt"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/schema"
	"go.laravel.com/urls"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type Settings struct {
	ID              int64     `json:"id"`
	ExpiringDays    int64     `json:"expiring_days"`
	AlertOnExpiring bool      `json:"alert_on_expiring"`
	ShowClosed      bool      `json:"show_closed"`
	CreatedAt       time.Time `json:"-"`
	UpdatedAt       time.Time `json:"-"`
}

func (Settings) TableName() string { return "allocation_summary_settings" }

var migrations = []db.Migration{
	{Name: "2026_12_14_300000_create_allocation_summary_settings_table", Run: createSettingsTable},
}

// createSettingsTable also inserts the only row, so reading the settings never has to create them.
func createSettingsTable(ctx context.Context) error {
	err := schema.Create(ctx, "allocation_summary_settings", func(table *schema.Blueprint) {
		table.ID()
		table.BigInteger("expiring_days")
		table.Boolean("alert_on_expiring")
		table.Boolean("show_closed")
		table.Timestamps()
	})
	if err != nil {
		return err
	}

	return model.Create(ctx, &Settings{ExpiringDays: 30, AlertOnExpiring: true})
}

func settings(ctx context.Context) (Settings, error) {
	return model.Query[Settings]().OrderBy("id").First(ctx)
}

var settingsFields = []fields.Field{
	{
		Name:     "expiring_days",
		Label:    "Days before the end date",
		Help:     "Active allocations that end within this many days count as ending soon.",
		Type:     fields.Integer,
		Required: true,
		Min:      new(int64(1)),
	},
	{Name: "alert_on_expiring", Label: "Show an alert on projects with allocations ending soon", Type: fields.Boolean},
	{Name: "show_closed", Label: "Count denied, revoked and expired allocations", Type: fields.Boolean},
}

func editSettings(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	current, err := settings(r)
	if err != nil {
		return web.Fail(err)
	}
	action, err := urls.Route(r, "allocation-summary.settings.update")
	if err != nil {
		return web.Fail(err)
	}

	return plugin.Form{
		Title:  "Allocation summary settings",
		Action: action,
		Fields: settingsFields,
		Values: fields.Values{
			"expiring_days":     current.ExpiringDays,
			"alert_on_expiring": current.AlertOnExpiring,
			"show_closed":       current.ShowClosed,
		},
	}.Render()
}

func updateSettings(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	values, err := plugin.Submitted(r, settingsFields)
	if err != nil {
		return web.Fail(err)
	}
	current, err := settings(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Update(r, &current, db.Values(values)); err != nil {
		return web.Fail(fmt.Errorf("saving the allocation summary settings: %w", err))
	}

	return web.Back()
}
