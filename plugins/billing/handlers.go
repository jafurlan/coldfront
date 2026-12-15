// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"fmt"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/urls"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type statementRow struct {
	ID      int64  `json:"id"`
	Project string `json:"project"`
	Month   string `json:"month"`
	Total   string `json:"total"`
}

type projectRow struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Amount string `json:"amount"`
}

// index lists the projects that the user owns, or every project for an administrator.
func index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	query := model.Query[models.Project]().OrderBy("name")
	if !user.IsAdmin {
		query = query.WhereEq("owner_id", user.ID)
	}
	projects, err := query.Get(r)
	if err != nil {
		return web.Fail(err)
	}
	ids := make([]int64, len(projects))
	for i, project := range projects {
		ids[i] = project.ID
	}
	charges, err := chargesFor(r, date.Today(r), ids...)
	if err != nil {
		return web.Fail(err)
	}
	current := []projectRow{}
	for _, project := range projects {
		if lines := charges[project.ID]; len(lines) > 0 {
			current = append(current, projectRow{project.ID, project.Name, number.Cents(total(lines), currency)})
		}
	}
	page, err := model.Query[Statement]().WhereIn("project_id", ids).With("project").OrderByDesc("month").OrderBy("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/billing/Statements", inertia.Props{
		"month":      date.Today(r).Format(monthLayout),
		"current":    current,
		"statements": page.Map(row),
	})
}

func row(statement Statement) statementRow {
	return statementRow{statement.ID, statement.Project.Name, statement.Month.Format(monthLayout), number.Cents(statement.TotalCents, currency)}
}

type lineRow struct {
	ID           int64  `json:"id"`
	AllocationID int64  `json:"allocation_id"`
	Resource     string `json:"resource"`
	Quantity     string `json:"quantity"`
	Price        string `json:"price"`
	Amount       string `json:"amount"`
}

type costCenter struct {
	Name  string    `json:"name"`
	Total string    `json:"total"`
	Lines []lineRow `json:"lines"`
}

func show(r *web.Request) *web.Response {
	statement, err := model.FromRoute[Statement](r, "statement")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &statement, "project", "lines"); err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateProject(statement.Project)); err != nil {
		return web.Fail(err)
	}

	var names []string
	byCenter := map[string][]Line{}
	for _, line := range statement.Lines {
		if _, seen := byCenter[line.CostCenter]; !seen {
			names = append(names, line.CostCenter)
		}
		byCenter[line.CostCenter] = append(byCenter[line.CostCenter], line)
	}
	centers := make([]costCenter, 0, len(names))
	for _, name := range names {
		center := costCenter{Name: name, Total: number.Cents(total(byCenter[name]), currency)}
		for _, line := range byCenter[name] {
			per := units[line.Unit]
			center.Lines = append(center.Lines, lineRow{
				ID: line.ID, AllocationID: line.AllocationID, Resource: line.Resource,
				Quantity: per.format(line.Quantity),
				Price:    number.Cents(line.PriceCents, currency) + " per " + per.name,
				Amount:   number.Cents(line.AmountCents, currency),
			})
		}
		centers = append(centers, center)
	}

	return inertia.Render("plugins/billing/Statement", inertia.Props{
		"statement":   row(statement),
		"projectId":   statement.ProjectID,
		"costCenters": centers,
	})
}

type priced struct {
	key
	field fields.Field
}

// pricedResources lists every resource that has a meter, with the form field for its rate.
func pricedResources(ctx context.Context) ([]priced, error) {
	var resources []priced
	for _, kind := range plugin.From(ctx).ResourceTypes() {
		if kind.Meter == nil {
			continue
		}
		offers, err := kind.Offers(ctx)
		if err != nil {
			return nil, err
		}
		for _, offer := range offers {
			resources = append(resources, priced{key{kind.Name(), offer.ID}, fields.Field{
				// Dots in a field's name would nest it in the submitted form.
				Name:  fmt.Sprintf("%s_%d", strings.ReplaceAll(kind.Name(), ".", "_"), offer.ID),
				Label: fmt.Sprintf("%s (%s)", offer.Name, kind.Label),
				Help:  fmt.Sprintf("Dollars per %s.", units[kind.Meter.Unit].name),
				Type:  fields.Money,
			}})
		}
	}

	return resources, nil
}

func definitions(resources []priced) []fields.Field {
	list := make([]fields.Field, len(resources))
	for i, resource := range resources {
		list[i] = resource.field
	}

	return list
}

func editRates(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	resources, err := pricedResources(r)
	if err != nil {
		return web.Fail(err)
	}
	current, err := rates(r)
	if err != nil {
		return web.Fail(err)
	}
	values := fields.Values{}
	for _, resource := range resources {
		if rate, ok := current[resource.key]; ok {
			values[resource.field.Name] = rate.PriceCents
		}
	}
	action, err := urls.Route(r, "billing.rates.update")
	if err != nil {
		return web.Fail(err)
	}

	return plugin.Form{
		Title: "Rates", Action: action, Fields: definitions(resources), Values: fields.Input(definitions(resources), values),
	}.Render()
}

// updateRates deletes the rates that were left empty, which makes those resources free.
func updateRates(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	resources, err := pricedResources(r)
	if err != nil {
		return web.Fail(err)
	}
	values, err := plugin.Submitted(r, definitions(resources))
	if err != nil {
		return web.Fail(err)
	}
	current, err := rates(r)
	if err != nil {
		return web.Fail(err)
	}

	err = db.Transaction(r, func(ctx context.Context) error {
		for _, resource := range resources {
			rate, exists := current[resource.key]
			price, set := values[resource.field.Name].(int64)
			var err error
			switch {
			case exists && set:
				err = model.Update(ctx, &rate, db.Values{"price_cents": price})
			case exists:
				err = model.Delete(ctx, &rate)
			case set:
				err = model.Create(ctx, &Rate{ResourceType: resource.resourceType, ResourceID: resource.resourceID, PriceCents: price})
			}
			if err != nil {
				return err
			}
		}

		return nil
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
