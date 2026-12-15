// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/urls"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/discussions"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type invoiceRow struct {
	ID      int64  `json:"id"`
	Number  string `json:"number"`
	Project string `json:"project"`
	Month   string `json:"month"`
	// Status is "overdue" for a sent invoice that is past its due date.
	Status string     `json:"status"`
	DueOn  *date.Date `json:"due_on"`
	Total  string     `json:"total"`
}

func row(ctx context.Context, invoice Invoice) invoiceRow {
	status := string(invoice.Status)
	if invoice.overdue(date.Today(ctx)) {
		status = "overdue"
	}

	return invoiceRow{
		invoice.ID, invoice.Number(), invoice.Project.Name, invoice.Month.Format(monthLayout), status, invoice.DueOn, number.Cents(invoice.TotalCents, currency),
	}
}

type projectRow struct {
	ID     int64  `json:"id"`
	Name   string `json:"name"`
	Amount string `json:"amount"`
}

type filters struct {
	Status Status `json:"status"`
}

// index covers the projects that the user owns, or every project for an administrator.
func index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	filter, err := r.Query[filters]()
	if err != nil {
		return web.Fail(err)
	}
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
	today := date.Today(r)
	charges, err := chargesFor(r, today, ids...)
	if err != nil {
		return web.Fail(err)
	}
	current := []projectRow{}
	for _, project := range projects {
		if lines := charges[project.ID]; len(lines) > 0 {
			current = append(current, projectRow{project.ID, project.Name, number.Cents(total(lines), currency)})
		}
	}
	invoices := model.Query[Invoice]().Scope(invoicesVisibleTo(user))
	if filter.Status != "" {
		invoices = invoices.WhereEq("status", filter.Status)
	}
	page, err := invoices.With("project").OrderByDesc("month").OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}
	statuses := []Status{Sent, Paid, Void}
	var months []fields.Option
	if user.IsAdmin {
		statuses = append([]Status{Draft}, statuses...)
		for ago := 1; ago <= 12; ago++ {
			month := plugin.FirstOfMonth(today).AddMonths(-ago)
			months = append(months, fields.Option{Value: month.String(), Label: month.Format(monthLayout)})
		}
	}

	return inertia.Render("plugins/billing/Invoices", inertia.Props{
		"month":    today.Format(monthLayout),
		"current":  current,
		"invoices": page.Map(func(invoice Invoice) invoiceRow { return row(r, invoice) }),
		"filters":  filter,
		"statuses": statuses,
		"months":   months,
	})
}

type draftForm struct {
	Month date.Date `json:"month"`
}

func (f *draftForm) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Month, rule.Required))
}

func draft(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[draftForm]()
	if err != nil {
		return web.Fail(err)
	}
	created, err := DraftAll(r, form.Month)
	if errors.Is(err, ErrMonthNotOver) {
		return web.Invalid("month", "That month isn't over yet.")
	}
	if err != nil {
		return web.Fail(err)
	}
	if created == 0 {
		return web.Invalid("month", "Every project with charges already has an invoice for that month.")
	}

	return web.Back()
}

type lineRow struct {
	ID           int64    `json:"id"`
	AllocationID int64    `json:"allocation_id"`
	Kind         LineKind `json:"kind"`
	Resource     string   `json:"resource"`
	Description  string   `json:"description"`
	Quantity     string   `json:"quantity"`
	Price        string   `json:"price"`
	Amount       string   `json:"amount"`
}

type costCenter struct {
	Name  string    `json:"name"`
	Total string    `json:"total"`
	Lines []lineRow `json:"lines"`
}

func costCenters(lines []Line) []costCenter {
	var names []string
	byCenter := map[string][]Line{}
	for _, line := range lines {
		if _, seen := byCenter[line.CostCenter]; !seen {
			names = append(names, line.CostCenter)
		}
		byCenter[line.CostCenter] = append(byCenter[line.CostCenter], line)
	}
	centers := make([]costCenter, 0, len(names))
	for _, name := range names {
		center := costCenter{Name: name, Total: number.Cents(total(byCenter[name]), currency)}
		for _, line := range byCenter[name] {
			shown := lineRow{
				ID: line.ID, AllocationID: line.AllocationID, Kind: line.Kind, Resource: line.Resource,
				Description: line.Description, Amount: number.Cents(line.AmountCents, currency),
			}
			if per := units[line.Unit]; line.Kind != DiscountLine {
				shown.Quantity, shown.Price = per.format(line.Quantity), number.Cents(line.PriceCents, currency)+" per "+per.name
			}
			center.Lines = append(center.Lines, shown)
		}
		centers = append(centers, center)
	}

	return centers
}

func show(r *web.Request) *web.Response {
	invoice, err := model.FromRoute[Invoice](r, "invoice")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, invoice.AuthorizeView); err != nil {
		return web.Fail(err)
	}
	if err := model.Load(r, &invoice, "project.owner", "lines"); err != nil {
		return web.Fail(err)
	}
	slices.SortFunc(invoice.Lines, func(a, b Line) int { return cmp.Compare(a.ID, b.ID) })
	discussion, err := discussions.Of(r, &invoice)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/billing/Invoice", inertia.Props{
		"invoice":     row(r, invoice),
		"projectId":   invoice.ProjectID,
		"owner":       invoice.Project.Owner.Name,
		"costCenters": costCenters(invoice.Lines),
		"issuedOn":    invoice.IssuedOn,
		"paidOn":      invoice.PaidOn,
		"method":      invoice.PaymentMethod,
		"reference":   invoice.PaymentReference,
		"voidReason":  invoice.VoidReason,
		"methods":     methods,
		"today":       date.Today(r),
		"canManage":   models.CurrentUser(r).IsAdmin,
		"discussion":  discussion,
	})
}

func administered(r *web.Request) (Invoice, error) {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return Invoice{}, err
	}

	return model.FromRoute[Invoice](r, "invoice")
}

func recalculate(r *web.Request) *web.Response {
	invoice, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	if err := Recalculate(r, invoice.ID); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

var methods = []string{"Internal transfer", "Check", "Card", "Other"}

type statusForm struct {
	Status    Status     `json:"status"`
	PaidOn    *date.Date `json:"paid_on"`
	Method    string     `json:"method"`
	Reference *string    `json:"reference"`
	Reason    string     `json:"reason"`
}

func (f *statusForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Status, rule.Required, rule.In(Sent, Paid, Void)),
		rule.Field(&f.PaidOn, rule.When(f.Status == Paid, rule.Required, rule.TodayOrBefore)).Label("payment date"),
		rule.Field(&f.Method, rule.When(f.Status == Paid, rule.Required, rule.In(methods...))),
		rule.Field(&f.Reference, rule.Max(100)),
		rule.Field(&f.Reason, rule.When(f.Status == Void, rule.Required, rule.Max(500))),
	)
}

func updateStatus(r *web.Request) *web.Response {
	invoice, err := administered(r)
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[statusForm]()
	if err != nil {
		return web.Fail(err)
	}
	switch form.Status {
	case Sent:
		err = Send(r, invoice.ID)
	case Paid:
		err = Pay(r, invoice.ID, Payment{*form.PaidOn, form.Method, form.Reference})
	case Void:
		err = Cancel(r, invoice.ID, form.Reason)
	}
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

// billable is a resource that has a meter.
type billable struct {
	key
	name string
	unit plugin.Unit
}

func billables(ctx context.Context) ([]billable, error) {
	var resources []billable
	for _, kind := range plugin.From(ctx).ResourceTypes() {
		if kind.Meter == nil {
			continue
		}
		offers, err := kind.Offers(ctx)
		if err != nil {
			return nil, err
		}
		for _, offer := range offers {
			resources = append(resources, billable{key{kind.Name(), offer.ID}, fmt.Sprintf("%s (%s)", offer.Name, kind.Label), kind.Meter.Unit})
		}
	}

	return resources, nil
}

type priced struct {
	key
	field fields.Field
}

// pricedResources lists every billable resource with the form field for its rate.
func pricedResources(ctx context.Context) ([]priced, error) {
	resources, err := billables(ctx)
	if err != nil {
		return nil, err
	}
	list := make([]priced, len(resources))
	for i, resource := range resources {
		list[i] = priced{resource.key, fields.Field{
			// Dots in a field's name would nest it in the submitted form.
			Name:  fmt.Sprintf("%s_%d", strings.ReplaceAll(resource.resourceType, ".", "_"), resource.resourceID),
			Label: resource.name,
			Help:  fmt.Sprintf("Dollars per %s.", units[resource.unit].name),
			Type:  fields.Money,
		}}
	}

	return list, nil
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
