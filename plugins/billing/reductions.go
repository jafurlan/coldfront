// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"fmt"
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

type reductionRow struct {
	ID       int64  `json:"id"`
	Amount   string `json:"amount"`
	Resource string `json:"resource"`
	Project  string `json:"project"`
	Reason   string `json:"reason"`
}

func (k key) String() string { return fmt.Sprintf("%s:%d", k.resourceType, k.resourceID) }

func reductionsPage(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	resources, err := billables(r)
	if err != nil {
		return web.Fail(err)
	}
	byKey, resourceOptions := map[key]billable{}, []fields.Option{}
	for _, resource := range resources {
		byKey[resource.key] = resource
		resourceOptions = append(resourceOptions, fields.Option{Value: resource.key.String(), Label: resource.name})
	}
	name := func(k key) string {
		if resource, ok := byKey[k]; ok {
			return resource.name
		}

		return "Unavailable resource"
	}
	projects, err := model.Query[models.Project]().OrderBy("name").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	projectOptions := make([]fields.Option, len(projects))
	for i, project := range projects {
		projectOptions[i] = fields.Option{Value: strconv.FormatInt(project.ID, 10), Label: project.Name}
	}

	allowances, err := model.Query[Allowance]().With("project").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	free := make([]reductionRow, len(allowances))
	for i, allowance := range allowances {
		k := key{allowance.ResourceType, allowance.ResourceID}
		free[i] = reductionRow{ID: allowance.ID, Resource: name(k), Amount: strconv.FormatInt(allowance.Quantity, 10)}
		if resource, ok := byKey[k]; ok {
			free[i].Amount = units[resource.unit].format(float64(allowance.Quantity))
		}
		if allowance.Project != nil {
			free[i].Project = allowance.Project.Name
		}
	}
	discounts, err := model.Query[Discount]().With("project").OrderBy("id").Get(r)
	if err != nil {
		return web.Fail(err)
	}
	off := make([]reductionRow, len(discounts))
	for i, discount := range discounts {
		off[i] = reductionRow{ID: discount.ID, Reason: discount.Reason}
		if discount.Percent != nil {
			off[i].Amount = fmt.Sprintf("%d%%", *discount.Percent)
		} else if discount.AmountCents != nil {
			off[i].Amount = number.Cents(*discount.AmountCents, currency)
		}
		if discount.ResourceType != nil && discount.ResourceID != nil {
			off[i].Resource = name(key{*discount.ResourceType, *discount.ResourceID})
		}
		if discount.Project != nil {
			off[i].Project = discount.Project.Name
		}
	}

	return inertia.Render("plugins/billing/Reductions", inertia.Props{
		"allowances": free, "discounts": off, "resources": resourceOptions, "projects": projectOptions,
	})
}

// chosen finds the resource that a form names.
func chosen(ctx context.Context, name string) (billable, error) {
	resources, err := billables(ctx)
	if err != nil {
		return billable{}, err
	}
	for _, resource := range resources {
		if resource.key.String() == name {
			return resource, nil
		}
	}

	return billable{}, invalid("resource", "Choose a resource.")
}

func invalid(field, message string) error {
	var failed validation.Errors
	failed.Add(field, message)

	return &web.InputError{Fields: failed}
}

type allowanceForm struct {
	Resource  string `json:"resource"`
	ProjectID *int64 `json:"project_id"`
	Quantity  string `json:"quantity"`
}

func (f *allowanceForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Resource, rule.Required),
		rule.Field(&f.ProjectID, model.Exists[models.Project]("id")).Label("project"),
		rule.Field(&f.Quantity, rule.Required),
	)
}

func storeAllowance(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[allowanceForm]()
	if err != nil {
		return web.Fail(err)
	}
	resource, err := chosen(r, form.Resource)
	if err != nil {
		return web.Fail(err)
	}
	quantity, err := parseQuantity(form.Quantity, resource.unit)
	if err != nil {
		return web.Fail(err)
	}

	return create(r, &Allowance{
		ResourceType: resource.resourceType, ResourceID: resource.resourceID, ProjectID: form.ProjectID, Quantity: quantity,
	})
}

func parseQuantity(text string, measured plugin.Unit) (int64, error) {
	if measured == plugin.Bytes {
		size, err := fields.ParseBytes(text)
		if err != nil || size <= 0 {
			return 0, invalid("quantity", "Enter a size, such as 1 TB.")
		}

		return size, nil
	}
	amount, err := strconv.ParseInt(strings.ReplaceAll(strings.TrimSpace(text), ",", ""), 10, 64)
	if err != nil || amount <= 0 {
		return 0, invalid("quantity", "Enter a whole number of hours, such as 1000.")
	}

	return amount, nil
}

type discountForm struct {
	Reason    string         `json:"reason"`
	Resource  string         `json:"resource"`
	ProjectID *int64         `json:"project_id"`
	Percent   *int64         `json:"percent"`
	Amount    map[string]any `json:"amount"`
}

func (f *discountForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Reason, rule.Required, rule.Max(100)),
		rule.Field(&f.ProjectID, model.Exists[models.Project]("id")).Label("project"),
		rule.Field(&f.Percent, rule.Between(1, 100)),
	)
}

func storeDiscount(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[discountForm]()
	if err != nil {
		return web.Fail(err)
	}
	discount := Discount{Reason: form.Reason, ProjectID: form.ProjectID, Percent: form.Percent}
	values, failed, err := fields.Validate(r, "amount", []fields.Field{{Name: "dollars", Label: "Amount", Type: fields.Money, Min: new(int64(1))}}, form.Amount)
	if err != nil {
		return web.Fail(err)
	}
	if len(failed) > 0 {
		return web.InvalidErrors(failed)
	}
	if cents, ok := values["dollars"].(int64); ok {
		discount.AmountCents = &cents
	}
	if (discount.Percent == nil) == (discount.AmountCents == nil) {
		return web.Invalid("percent", "Enter either a percentage or an amount.")
	}
	if form.Resource != "" {
		resource, err := chosen(r, form.Resource)
		if err != nil {
			return web.Fail(err)
		}
		discount.ResourceType, discount.ResourceID = &resource.resourceType, &resource.resourceID
	}

	return create(r, &discount)
}

func create[T any](r *web.Request, record *T) *web.Response {
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, record) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func destroyAllowance(r *web.Request) *web.Response { return destroy[Allowance](r, "allowance") }

func destroyDiscount(r *web.Request) *web.Response { return destroy[Discount](r, "discount") }

func destroy[T any](r *web.Request, param string) *web.Response {
	if err := auth.Authorize(r, models.Administer()); err != nil {
		return web.Fail(err)
	}
	record, err := model.FromRoute[T](r, param)
	if err != nil {
		return web.Fail(err)
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &record) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
