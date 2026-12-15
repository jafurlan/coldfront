// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package dashboard

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/str"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

func charts(user *models.User) func(context.Context) ([]plugin.Chart, error) {
	return func(ctx context.Context) ([]plugin.Chart, error) {
		sources := []plugin.ChartSource{requestsByMonth, allocationsByStatus, activeByType}
		questions, err := fields.Custom(ctx, "project")
		if err != nil {
			return nil, err
		}
		for _, question := range questions {
			if question.Type == fields.Select {
				sources = append(sources, projectsBy(question))
			}
		}

		return plugin.From(ctx).Charts(ctx, user, sources...), nil
	}
}

func requestsByMonth(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	months := plugin.Months(ctx, 12)
	requested, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		Where("created_at", ">=", months[0]).
		Pluck[time.Time](ctx, "created_at")
	if err != nil {
		return nil, err
	}
	counts := map[date.Date]float64{}
	for _, at := range requested {
		counts[plugin.FirstOfMonth(date.Of(at))]++
	}

	return &plugin.Chart{Title: "Allocations requested", Caption: "By month", Kind: plugin.Columns, Bars: plugin.MonthBars(months, counts)}, nil
}

type group struct {
	Status       models.Status `json:"status"`
	ResourceType string        `json:"resource_type"`
	Count        float64       `json:"count"`
}

func allocationsByStatus(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	groups, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		GroupBy("status").
		Select("status").
		SelectRaw("count(*) as count").
		Get[group](ctx)
	if err != nil {
		return nil, err
	}
	counts := map[models.Status]float64{}
	for _, group := range groups {
		counts[group.Status] = group.Count
	}
	var bars []plugin.Bar
	for _, status := range models.Statuses {
		if count := counts[status]; count > 0 {
			bars = append(bars, plugin.Bar{Label: string(status), Value: count})
		}
	}

	return &plugin.Chart{Title: "Allocations by status", Caption: "Every allocation so far", Kind: plugin.Statuses, Bars: bars}, nil
}

func activeByType(ctx context.Context, user *models.User) (*plugin.Chart, error) {
	groups, err := model.Query[models.Allocation]().
		Scope(models.AllocationsVisibleTo(user)).
		WhereEq("status", models.Active).
		GroupBy("resource_type").
		Select("resource_type").
		SelectRaw("count(*) as count").
		Get[group](ctx)
	if err != nil {
		return nil, err
	}
	bars := make([]plugin.Bar, len(groups))
	for i, group := range groups {
		bars[i] = plugin.Bar{Label: group.ResourceType, Value: group.Count}
		if resource, installed := plugin.From(ctx).Resource(group.ResourceType); installed {
			bars[i].Label = resource.Label
		}
	}

	return &plugin.Chart{Title: "Active allocations by resource", Caption: "Right now", Kind: plugin.Rows, Bars: plugin.RankedBars(bars)}, nil
}

// projectsBy counts the answers to a custom field that has a list of options.
func projectsBy(question fields.Field) plugin.ChartSource {
	return func(ctx context.Context, user *models.User) (*plugin.Chart, error) {
		bars := make([]plugin.Bar, len(question.Options))
		for i, option := range question.Options {
			count, err := model.Query[models.Project]().
				Scope(models.ProjectsVisibleTo(user)).
				WhereEq("custom_fields->"+question.Name, option.Value).
				Count(ctx)
			if err != nil {
				return nil, err
			}
			bars[i] = plugin.Bar{Label: option.Label, Value: float64(count)}
		}

		chart := &plugin.Chart{Title: "Projects by " + str.LowerFirst(question.Label), Caption: "Every project so far", Kind: plugin.Ring, Bars: bars}
		if len(bars) > plugin.MostShares {
			chart.Kind, chart.Bars = plugin.Rows, plugin.RankedBars(bars)
		}

		return chart, nil
	}
}
