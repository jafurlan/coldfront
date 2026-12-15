// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strconv"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/date"

	"coldfront.dev/core/models"
)

// Chart is one of the dashboard's statistics. The host draws it, so a plugin needs no JavaScript.
type Chart struct {
	Title   string    `json:"title"`
	Caption string    `json:"caption"`
	Kind    ChartKind `json:"kind"`
	// Currency is a code such as USD when the values are money.
	Currency string `json:"currency"`
	Bars     []Bar  `json:"bars"`
}

type ChartKind string

const (
	// Columns compares amounts over time.
	Columns ChartKind = "columns"
	// Area shows how something that never stops, such as use, rises and falls over time.
	Area ChartKind = "area"
	// Steps shows a running total over time. See RunningTotal.
	Steps ChartKind = "steps"
	// Rows compares named amounts with each other.
	Rows ChartKind = "rows"
	// Ring shows the shares of a whole. It has colors for five, so use Rows when there can be more.
	Ring ChartKind = "ring"
	// Statuses shows how a whole splits by status, in the colors of the status badges. Label must be the status.
	Statuses ChartKind = "statuses"
)

// MostShares is how many colors a Ring has.
const MostShares = 5

type Bar struct {
	Label string `json:"label"`
	// Tick is a shorter label for the axis. It may be empty.
	Tick  string  `json:"tick"`
	Value float64 `json:"value"`
	// Partial marks a period that isn't over yet.
	Partial bool `json:"partial"`
}

// ChartSource counts only what user may see. A chart that is nil or has nothing above zero is left out.
type ChartSource func(ctx context.Context, user *models.User) (*Chart, error)

// Charts returns the charts of sources and then those of the plugins. One that fails is reported and left out.
func (r *Registry) Charts(ctx context.Context, user *models.User, sources ...ChartSource) []Chart {
	for _, manifest := range r.manifests {
		sources = append(sources, manifest.Charts...)
	}
	charts := []Chart{}
	for _, source := range sources {
		chart, err := safely(func() (*Chart, error) { return source(ctx, user) })
		if err != nil {
			laravel.Report(ctx, fmt.Errorf("drawing a chart: %w", err))
			continue
		}
		if chart != nil && slices.ContainsFunc(chart.Bars, func(bar Bar) bool { return bar.Value > 0 }) {
			charts = append(charts, *chart)
		}
	}

	return charts
}

// Months returns the first days of the last count months, ending with the current one.
func Months(ctx context.Context, count int) []date.Date {
	current := FirstOfMonth(date.Today(ctx))
	months := make([]date.Date, count)
	for i := range months {
		months[i] = current.AddMonths(i - count + 1)
	}

	return months
}

func FirstOfMonth(day date.Date) date.Date {
	return date.Of(date.FirstOfMonth(day.In(time.UTC)))
}

// MonthBars makes one bar for each of the months that Months returned. Without the empty months at the start, a new site's chart isn't mostly blank, but at least six stay.
func MonthBars(months []date.Date, values map[date.Date]float64) []Bar {
	for len(months) > 6 && values[months[0]] == 0 {
		months = months[1:]
	}
	bars := make([]Bar, len(months))
	for i, month := range months {
		bars[i] = Bar{Label: month.Format("January 2006"), Tick: month.Format("Jan"), Value: values[month], Partial: i == len(months)-1}
	}

	return bars
}

// YearBars makes a bar for every year from the first one with a value to the last, but for no more than ten.
func YearBars(ctx context.Context, values map[int]float64) []Bar {
	if len(values) == 0 {
		return nil
	}
	first, last := 0, 0
	for year := range values {
		if first == 0 || year < first {
			first = year
		}
		last = max(last, year)
	}
	bars := []Bar{}
	for year := max(first, last-9); year <= last; year++ {
		bars = append(bars, Bar{Label: strconv.Itoa(year), Value: values[year], Partial: year == date.Now(ctx).Year()})
	}

	return bars
}

// RankedBars puts the largest first, leaves out zeros, and adds up what comes after the seventh.
func RankedBars(bars []Bar) []Bar {
	const most = 7
	bars = slices.DeleteFunc(bars, func(bar Bar) bool { return bar.Value == 0 })
	slices.SortStableFunc(bars, func(a, b Bar) int { return cmp.Compare(b.Value, a.Value) })
	if len(bars) <= most+1 {
		return bars
	}
	other := Bar{Label: "Other"}
	for _, bar := range bars[most:] {
		other.Value += bar.Value
	}

	return append(bars[:most:most], other)
}

// RunningTotal replaces each value with the sum of it and all the ones before. Earlier is what came before the first bar.
func RunningTotal(bars []Bar, earlier float64) []Bar {
	for i := range bars {
		earlier += bars[i].Value
		bars[i].Value = earlier
	}

	return bars
}
