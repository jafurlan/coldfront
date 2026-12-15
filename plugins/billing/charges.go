// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"fmt"
	"math"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/number"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/usage"
)

const (
	currency    = "USD"
	monthLayout = "January 2006"
)

// unit is the amount of a meter's unit that a rate is the price of.
type unit struct {
	size   float64
	name   string
	format func(quantity float64) string
}

var units = map[plugin.Unit]unit{
	plugin.Bytes:    {1 << 40, "TB for a month", func(q float64) string { return number.Format(q/(1<<40), 2) + " TB" }},
	plugin.CPUHours: {1000, "1,000 CPU hours", func(q float64) string { return number.Format(q, 0) + " CPU hours" }},
}

type key struct {
	resourceType string
	resourceID   int64
}

func rates(ctx context.Context) (map[key]Rate, error) {
	records, err := model.Query[Rate]().Get(ctx)
	if err != nil {
		return nil, err
	}
	byResource := map[key]Rate{}
	for _, rate := range records {
		byResource[key{rate.ResourceType, rate.ResourceID}] = rate
	}

	return byResource, nil
}

// reductions holds what is left of a project's allowances and fixed discounts while its lines are made.
type reductions struct {
	projectID int64
	free      map[key]float64
	discounts []Discount
	left      map[int64]int64
}

func reductionsFor(projectID int64, allowances []Allowance, discounts []Discount) *reductions {
	r := &reductions{projectID: projectID, free: map[key]float64{}, discounts: discounts, left: map[int64]int64{}}
	for _, allowance := range allowances {
		if allowance.ProjectID == nil || *allowance.ProjectID == projectID {
			r.free[key{allowance.ResourceType, allowance.ResourceID}] += float64(allowance.Quantity)
		}
	}
	for _, discount := range discounts {
		if discount.AmountCents != nil {
			r.left[discount.ID] = *discount.AmountCents
		}
	}

	return r
}

// allowance takes as much of the charge as is still free.
func (r *reductions) allowance(resource key, charge Line, per unit) *Line {
	free := min(r.free[resource], charge.Quantity)
	if free <= 0 {
		return nil
	}
	r.free[resource] -= free
	charge.Kind, charge.Quantity = AllowanceLine, free
	charge.AmountCents = -min(cost(free, per, charge.PriceCents), charge.AmountCents)

	return &charge
}

// discount lowers net, which is the charge after its allowance.
func (r *reductions) discount(resource key, charge Line, net int64) *Line {
	best, rank := -1, -1
	for i, discount := range r.discounts {
		forProject := discount.ProjectID != nil
		forResource := discount.ResourceType != nil && discount.ResourceID != nil
		if forProject && *discount.ProjectID != r.projectID || forResource && resource != (key{*discount.ResourceType, *discount.ResourceID}) {
			continue
		}
		specificity := 0
		if forProject {
			specificity++
		}
		if forResource {
			specificity += 2
		}
		if specificity > rank {
			best, rank = i, specificity
		}
	}
	if best < 0 || net <= 0 {
		return nil
	}
	discount, off := r.discounts[best], int64(0)
	if discount.Percent != nil {
		off = int64(math.Round(float64(net) * float64(*discount.Percent) / 100))
	} else {
		off = min(net, r.left[discount.ID])
		r.left[discount.ID] -= off
	}
	if off == 0 {
		return nil
	}
	charge.Kind, charge.Quantity, charge.AmountCents, charge.Description = DiscountLine, 0, -off, discount.Reason

	return &charge
}

func cost(quantity float64, per unit, priceCents int64) int64 {
	return int64(math.Round(quantity / per.size * float64(priceCents)))
}

// chargesFor returns the lines of each project for the month that day is in, at today's rates, allowances, and discounts. It knows resources only by their meters, so it works for any plugin's.
func chargesFor(ctx context.Context, day date.Date, projectIDs ...int64) (map[int64][]Line, error) {
	prices, err := rates(ctx)
	if err != nil {
		return nil, err
	}
	allowances, err := model.Query[Allowance]().Get(ctx)
	if err != nil {
		return nil, err
	}
	// Of two equally specific discounts, the newest wins.
	discounts, err := model.Query[Discount]().OrderByDesc("id").Get(ctx)
	if err != nil {
		return nil, err
	}
	billed, err := model.Query[models.Allocation]().WhereIn("project_id", projectIDs).OrderBy("id").Get(ctx)
	if err != nil {
		return nil, err
	}
	if err := allocations.LoadResources(ctx, billed); err != nil {
		return nil, err
	}
	first := firstOf(day)
	used, err := usage.Over(ctx, billed, first, first.AddMonths(1))
	if err != nil {
		return nil, err
	}

	registry, costCenterField := plugin.From(ctx), laravel.ServicesOf[billing](ctx).costCenterField
	lines, reduced := map[int64][]Line{}, map[int64]*reductions{}
	for _, allocation := range billed {
		resource := key{allocation.ResourceType, allocation.ResourceID}
		quantity, price := used[allocation.ID], prices[resource].PriceCents
		if quantity == 0 || price == 0 {
			continue
		}
		kind, _ := registry.Resource(allocation.ResourceType)
		per, known := units[kind.Meter.Unit]
		if !known {
			return nil, fmt.Errorf("billing: there is no billing unit for %q", kind.Meter.Unit)
		}
		costCenter, _ := allocation.CustomFields.V[costCenterField].(string)
		charge := Line{
			AllocationID: allocation.ID,
			Kind:         ChargeLine,
			Resource:     allocations.NewRow(ctx, allocation).Resource,
			CostCenter:   costCenter,
			Quantity:     quantity,
			Unit:         kind.Meter.Unit,
			PriceCents:   price,
			AmountCents:  cost(quantity, per, price),
		}
		id := allocation.ProjectID
		if reduced[id] == nil {
			reduced[id] = reductionsFor(id, allowances, discounts)
		}
		lines[id] = append(lines[id], charge)
		net := charge.AmountCents
		if line := reduced[id].allowance(resource, charge, per); line != nil {
			lines[id], net = append(lines[id], *line), net+line.AmountCents
		}
		if line := reduced[id].discount(resource, charge, net); line != nil {
			lines[id] = append(lines[id], *line)
		}
	}

	return lines, nil
}

func total(lines []Line) int64 {
	var cents int64
	for _, line := range lines {
		cents += line.AmountCents
	}

	return cents
}

func firstOf(day date.Date) date.Date {
	return date.Of(date.FirstOfMonth(day.In(time.UTC)))
}
