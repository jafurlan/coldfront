// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package research

import (
	"context"

	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

func publicationsByYear(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	years, err := model.Query[Publication]().
		WhereHas("projects", models.ProjectsVisibleTo(user)).
		WhereNotNull("year").
		Pluck[int](ctx, "year")
	if err != nil {
		return nil, err
	}
	counts := map[int]float64{}
	for _, year := range years {
		counts[year]++
	}

	return &plugin.Chart{Title: "Publications", Caption: "By year of publication", Kind: plugin.Columns, Bars: plugin.YearBars(ctx, counts)}, nil
}

func fundingByYear(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	awards, err := model.Query[Award]().
		WhereHas("projects", models.ProjectsVisibleTo(user)).
		WhereNotNull("amount_cents").
		WhereNotNull("starts_on").
		Get(ctx)
	if err != nil {
		return nil, err
	}
	amounts, sum := map[int]float64{}, 0.0
	for _, award := range awards {
		amount := float64(*award.AmountCents) / 100
		amounts[award.StartsOn.Year] += amount
		sum += amount
	}

	bars := plugin.YearBars(ctx, amounts)
	for _, bar := range bars {
		sum -= bar.Value
	}

	return &plugin.Chart{
		Title: "Funding awarded", Caption: "Running total, by the year an award starts", Kind: plugin.Steps, Currency: "USD", Bars: plugin.RunningTotal(bars, sum),
	}, nil
}
