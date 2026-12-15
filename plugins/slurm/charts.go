// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/usage"
)

func hoursByMonth(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	allocations, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		WhereIn("resource_type", []string{Cluster{}.MorphName(), Partition{}.MorphName()}).
		Get(ctx)
	if err != nil || len(allocations) == 0 {
		return nil, err
	}
	months, hours := plugin.Months(ctx, 6), map[date.Date]float64{}
	for _, month := range months {
		used, err := usage.Over(ctx, allocations, month, month.AddMonths(1))
		if err != nil {
			return nil, err
		}
		for _, amount := range used {
			hours[month] += amount
		}
	}

	return &plugin.Chart{Title: "CPU hours used", Caption: "By month", Kind: plugin.Area, Bars: plugin.MonthBars(months, hours)}, nil
}
