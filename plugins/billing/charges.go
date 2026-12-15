// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"math"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/console"
	"go.laravel.com/date"
	"go.laravel.com/db"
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

// chargesFor returns the charges of each project for the month that day is in, at today's rates. It knows resources only by their meters, so it works for any plugin's.
func chargesFor(ctx context.Context, day date.Date, projectIDs ...int64) (map[int64][]Line, error) {
	prices, err := rates(ctx)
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
	charges := map[int64][]Line{}
	for _, allocation := range billed {
		quantity, price := used[allocation.ID], prices[key{allocation.ResourceType, allocation.ResourceID}].PriceCents
		if quantity == 0 || price == 0 {
			continue
		}
		resource, _ := registry.Resource(allocation.ResourceType)
		per, known := units[resource.Meter.Unit]
		if !known {
			return nil, fmt.Errorf("billing: there is no billing unit for %q", resource.Meter.Unit)
		}
		costCenter, _ := allocation.CustomFields.V[costCenterField].(string)
		charges[allocation.ProjectID] = append(charges[allocation.ProjectID], Line{
			AllocationID: allocation.ID,
			Resource:     allocations.NewRow(ctx, allocation).Resource,
			CostCenter:   costCenter,
			Quantity:     quantity,
			Unit:         resource.Meter.Unit,
			PriceCents:   price,
			AmountCents:  int64(math.Round(quantity / per.size * float64(price))),
		})
	}

	return charges, nil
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

// Issue creates the statements for the month that day is in and returns how many it created. Projects that already have one, or owe nothing, are skipped.
func Issue(ctx context.Context, day date.Date) (int, error) {
	month := firstOf(day)
	if !month.AddMonths(1).AddDays(-1).Before(date.Today(ctx)) {
		return 0, errors.New("the month isn't over yet")
	}
	ids, err := model.Query[models.Project]().OrderBy("id").Pluck[int64](ctx, "id")
	if err != nil {
		return 0, err
	}
	charges, err := chargesFor(ctx, month, ids...)
	if err != nil {
		return 0, err
	}
	issued := 0
	for _, id := range ids {
		lines := charges[id]
		if len(lines) == 0 {
			continue
		}
		err := db.Transaction(ctx, func(ctx context.Context) error {
			statement, created, err := model.FirstOrCreate[Statement](ctx, db.Values{"project_id": id, "month": month}, db.Values{"total_cents": total(lines)})
			if err != nil || !created {
				return err
			}
			issued++

			return model.CreateManyRelated(ctx, &statement, "lines", lines)
		})
		if err != nil {
			return issued, fmt.Errorf("billing project %d: %w", id, err)
		}
	}

	return issued, nil
}

type issueStatements struct {
	month string
}

func (*issueStatements) Name() string        { return "billing:issue" }
func (*issueStatements) Description() string { return "Issue the billing statements for a month" }

func (i *issueStatements) Flags(flags *flag.FlagSet) {
	flags.StringVar(&i.month, "month", "", "The `month` to bill, such as 2026-11, instead of last month")
}

func (i *issueStatements) Run(ctx context.Context, c *console.Console) error {
	day := firstOf(date.Today(ctx)).AddDays(-1)
	if i.month != "" {
		parsed, err := date.Parse(i.month + "-01")
		if err != nil {
			return fmt.Errorf("%q is not a month, such as 2026-11", i.month)
		}
		day = parsed
	}
	issued, err := Issue(ctx, day)
	if err != nil {
		return err
	}
	c.Successf("Issued %d statements for %s.", issued, day.Format(monthLayout))

	return nil
}
