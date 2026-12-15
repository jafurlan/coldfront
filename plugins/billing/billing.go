// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package billing is a ColdFront plugin that charges projects for what they use.
package billing

import (
	"context"
	"embed"
	"fmt"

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
	"coldfront.dev/plugins/billing/views"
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
	app.Listeners(audit.Listeners[Allowance]()...)
	app.Listeners(audit.Listeners[Discount]()...)
	app.Listeners(audit.Listeners[Invoice]()...)
	app.Views("billing", views.Files)
	app.Services(b)
	app.Commands(&draftInvoices{})
	app.Schedule(func(_ context.Context, s *schedule.Schedule) {
		s.Command((&draftInvoices{}).Name()).MonthlyOn(1, "07:00").OnOneRunner()
	})
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			route.Get("/billing/invoices", index).Name("billing.index")
			route.Post("/billing/invoices", draft).Name("billing.invoices.store")
			route.Get("/billing/invoices/{invoice}", show).Name("billing.invoices.show")
			route.Put("/billing/invoices/{invoice}/lines", recalculate).Name("billing.invoices.lines.update")
			route.Put("/billing/invoices/{invoice}/status", updateStatus).Name("billing.invoices.status.update")
			route.Get("/billing/reductions", reductionsPage).Name("billing.reductions.index")
			route.Post("/billing/allowances", storeAllowance).Name("billing.allowances.store")
			route.Delete("/billing/allowances/{allowance}", destroyAllowance).Name("billing.allowances.destroy")
			route.Post("/billing/discounts", storeDiscount).Name("billing.discounts.store")
			route.Delete("/billing/discounts/{discount}", destroyDiscount).Name("billing.discounts.destroy")
			route.Get("/billing/rates", editRates).Name("billing.rates.edit")
			route.Put("/billing/rates", updateRates).Name("billing.rates.update")
		})
	})

	return nil
}

func (billing) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:     "billing",
		Frontend: files,
		Nav: []plugin.NavItem{
			{Label: "Invoices", Route: "billing.index"},
			{Label: "Rates", Route: "billing.rates.edit", AdminOnly: true},
			{Label: "Allowances and discounts", Route: "billing.reductions.index", AdminOnly: true},
		},
		Slots:    []plugin.Slot{plugin.OnProject(plugin.Aside, card), plugin.OnDashboard(plugin.Alerts, overdue), plugin.OnDashboard(plugin.Alerts, drafts)},
		Charts:   []plugin.ChartSource{billedByMonth},
		Subjects: []models.Subject{Invoice{}},
	}
}

// card shows charges only to the people who may see the project's invoices.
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
	invoices, err := model.Query[Invoice]().
		WhereEq("project_id", project.ID).
		WhereIn("status", []Status{Sent, Paid}).
		OrderByDesc("month").
		Limit(1).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	for _, invoice := range invoices {
		url, err := urls.Route(ctx, "billing.invoices.show", "invoice", &invoice)
		if err != nil {
			return nil, err
		}
		props["last"] = map[string]string{
			"month": invoice.Month.Format(monthLayout), "total": number.Cents(invoice.TotalCents, currency), "url": url,
		}
	}

	return &plugin.Component{Name: "plugins/billing/ChargesCard", Props: props}, nil
}

// overdue tells owners about their late invoices, and administrators about all of them.
func overdue(ctx context.Context, user *models.User) (*plugin.Component, error) {
	count, err := model.Query[Invoice]().Scope(invoicesVisibleTo(user)).WhereEq("status", Sent).Where("due_on", "<", date.Today(ctx)).Count(ctx)
	if err != nil || count == 0 {
		return nil, err
	}

	return notice(ctx, "warning", fmt.Sprintf("%d %s overdue", count, plural(count, "invoice is", "invoices are")), Sent)
}

func drafts(ctx context.Context, user *models.User) (*plugin.Component, error) {
	count, err := model.Query[Invoice]().Scope(invoicesVisibleTo(user)).WhereEq("status", Draft).Count(ctx)
	if err != nil || count == 0 {
		return nil, err
	}

	return notice(ctx, "info", fmt.Sprintf("%d %s for review", count, plural(count, "draft invoice waits", "draft invoices wait")), Draft)
}

func notice(ctx context.Context, tone, title string, status Status) (*plugin.Component, error) {
	url, err := urls.Route(ctx, "billing.index", "status", status)
	if err != nil {
		return nil, err
	}

	return &plugin.Component{Name: "ui/Notice", Props: map[string]any{
		"tone": tone, "title": title, "link": map[string]string{"label": "Open invoices", "url": url},
	}}, nil
}

func plural(count int, one, many string) string {
	if count == 1 {
		return one
	}

	return many
}
