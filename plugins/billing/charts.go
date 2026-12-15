// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// billedByMonth leaves out drafts, whose amounts can still change.
func billedByMonth(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	// The current month has no invoices until it is over.
	months := plugin.Months(ctx, 13)[:12]
	invoices, err := model.Query[Invoice]().
		Scope(invoicesVisibleTo(user)).
		WhereIn("status", []Status{Sent, Paid}).
		Where("month", ">=", months[0]).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	amounts := map[date.Date]float64{}
	for _, invoice := range invoices {
		amounts[invoice.Month] += float64(invoice.TotalCents) / 100
	}
	bars := plugin.MonthBars(months, amounts)
	bars[len(bars)-1].Partial = false
	if last := bars[len(bars)-1]; last.Value == 0 {
		// Last month's invoices wait as drafts until someone sends them, so nothing billed doesn't mean nothing owed.
		bars = bars[:len(bars)-1]
	}

	return &plugin.Chart{Title: "Charges billed", Caption: "By month of use, without drafts", Kind: plugin.Columns, Currency: currency, Bars: bars}, nil
}
