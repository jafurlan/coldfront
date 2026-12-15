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

	return &plugin.Chart{Title: "Publications", Caption: "By year of publication", Bars: plugin.YearBars(ctx, counts)}, nil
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
	amounts := map[int]float64{}
	for _, award := range awards {
		amounts[award.StartsOn.Year] += float64(*award.AmountCents) / 100
	}

	return &plugin.Chart{Title: "Funding awarded", Caption: "The full amount, in the year an award starts", Currency: "USD", Bars: plugin.YearBars(ctx, amounts)}, nil
}
