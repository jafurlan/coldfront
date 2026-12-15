// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package billing is a ColdFront plugin that charges projects for what they use.
package billing

import (
	"context"
	"embed"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/routing"
	"go.laravel.com/schedule"
	"go.laravel.com/urls"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type billing struct {
	costCenterField string
}

// New takes the name of the custom field on allocations that holds the cost center to charge.
func New(costCenterField string) plugin.Plugin {
	return billing{costCenterField}
}

func (b billing) Register(app *laravel.Registrar) error {
	app.Migrations(migrations...)
	app.Listeners(audit.Listeners[Rate]()...)
	app.Services(b)
	app.Commands(&issueStatements{})
	app.Schedule(func(_ context.Context, s *schedule.Schedule) {
		s.Command((&issueStatements{}).Name()).MonthlyOn(1, "07:00").OnOneRunner()
	})
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			route.Get("/billing/statements", index).Name("billing.index")
			route.Get("/billing/statements/{statement}", show).Name("billing.statements.show")
			route.Get("/billing/rates", editRates).Name("billing.rates.edit")
			route.Put("/billing/rates", updateRates).Name("billing.rates.update")
		})
	})

	return nil
}

func (billing) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:     "billing",
		Label:    "Billing",
		Frontend: files,
		Nav: []plugin.NavItem{
			{Label: "Statements", Route: "billing.index"},
			{Label: "Rates", Route: "billing.rates.edit", AdminOnly: true},
		},
		Slots: []plugin.Slot{plugin.OnProject(plugin.Aside, card)},
	}
}

// card shows charges only to the people who may see the project's statements.
func card(ctx context.Context, project *models.Project) (*plugin.Component, error) {
	allowed, err := auth.Can(ctx, models.UpdateProject(project))
	if err != nil || !allowed {
		return nil, err
	}
	charges, err := chargesFor(ctx, date.Today(ctx), project.ID)
	if err != nil {
		return nil, err
	}
	props := map[string]any{"soFar": number.Cents(total(charges[project.ID]), currency), "last": nil}
	statements, err := model.Query[Statement]().WhereEq("project_id", project.ID).OrderByDesc("month").Limit(1).Get(ctx)
	if err != nil {
		return nil, err
	}
	for _, statement := range statements {
		url, err := urls.Route(ctx, "billing.statements.show", "statement", &statement)
		if err != nil {
			return nil, err
		}
		props["last"] = map[string]string{
			"month": statement.Month.Format(monthLayout), "total": number.Cents(statement.TotalCents, currency), "url": url,
		}
	}

	return &plugin.Component{Name: "plugins/billing/ChargesCard", Props: props}, nil
}
