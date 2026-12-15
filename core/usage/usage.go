// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package usage keeps the daily readings of the plugins' meters.
package usage

import (
	"context"
	"errors"
	"fmt"
	"math"

	"go.laravel.com/date"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// Record reads the meter of every active allocation and returns how many it read. Running it again on the same day replaces that day's readings.
func Record(ctx context.Context) (int, error) {
	allocations, err := model.Query[models.Allocation]().WhereEq("status", models.Active).OrderBy("id").Get(ctx)
	if err != nil {
		return 0, err
	}
	registry, today := plugin.From(ctx), date.Today(ctx)
	var records []models.UsageRecord
	var failed error
	for _, allocation := range allocations {
		resource, installed := registry.Resource(allocation.ResourceType)
		if !installed || resource.Meter == nil {
			continue
		}
		reading, err := resource.Meter.Read(ctx, &allocation)
		if err != nil {
			failed = errors.Join(failed, fmt.Errorf("reading the use of allocation %d: %w", allocation.ID, err))
			continue
		}
		records = append(records, models.UsageRecord{AllocationID: allocation.ID, RecordedOn: today, Used: reading.Used, Allowance: reading.Allowance})
	}
	if len(records) > 0 {
		if _, err := model.Upsert(ctx, records, []string{"allocation_id", "recorded_on"}); err != nil {
			return 0, err
		}
	}

	return len(records), failed
}

// History returns the last records of each allocation by its ID, oldest first.
func History(ctx context.Context, days int, allocationIDs ...int64) (map[int64][]models.UsageRecord, error) {
	records, err := model.Query[models.UsageRecord]().
		WhereIn("allocation_id", allocationIDs).
		Where("recorded_on", ">=", date.Today(ctx).AddDays(-days)).
		OrderBy("recorded_on").
		Get(ctx)
	if err != nil {
		return nil, err
	}
	history := map[int64][]models.UsageRecord{}
	for _, record := range records {
		history[record.AllocationID] = append(history[record.AllocationID], record)
	}

	return history, nil
}

const (
	// trend is how many days of records a forecast looks at, and minimum is how many it needs.
	trend   = 30
	minimum = 7
	// horizon is how many days ahead a forecast looks.
	horizon = 30
)

// RunsOutOn continues the trend of the last month. It returns nil when the allowance lasts for the next 30 days or until the allocation ends.
func RunsOutOn(records []models.UsageRecord, endsOn *date.Date) *date.Date {
	if len(records) == 0 {
		return nil
	}
	last := records[len(records)-1]
	if last.Used >= last.Allowance {
		return &last.RecordedOn
	}
	first := last
	for _, record := range records {
		if record.RecordedOn.DaysUntil(last.RecordedOn) <= trend {
			first = record
			break
		}
	}
	days := first.RecordedOn.DaysUntil(last.RecordedOn)
	if days < minimum || last.Used <= first.Used {
		return nil
	}

	left := math.Ceil(float64(last.Allowance-last.Used) * float64(days) / float64(last.Used-first.Used))
	if left > horizon {
		return nil
	}
	day := last.RecordedOn.AddDays(int(left))
	if endsOn != nil && day.After(*endsOn) {
		return nil
	}

	return &day
}

// Chart is an allocation's use over time.
type Chart struct {
	Label     string               `json:"label"`
	Unit      plugin.Unit          `json:"unit"`
	Records   []models.UsageRecord `json:"records"`
	RunsOutOn *date.Date           `json:"runs_out_on"`
}

// ChartOf returns nil when nothing has been recorded or the meter's plugin isn't installed.
func ChartOf(ctx context.Context, allocation models.Allocation) (*Chart, error) {
	resource, installed := plugin.From(ctx).Resource(allocation.ResourceType)
	if !installed || resource.Meter == nil {
		return nil, nil
	}
	history, err := History(ctx, 180, allocation.ID)
	if err != nil || len(history[allocation.ID]) == 0 {
		return nil, err
	}
	chart := Chart{Label: resource.Meter.Label, Unit: resource.Meter.Unit, Records: history[allocation.ID]}
	if allocation.Status == models.Active {
		chart.RunsOutOn = RunsOutOn(chart.Records, allocation.EndsOn)
	}

	return &chart, nil
}

// Over returns how much each allocation used from one day up to, but not including, another, in its meter's unit. For a cumulative meter that is the increase. For others it is the average over every day of the period, so a day without a record counts as zero.
func Over(ctx context.Context, allocations []models.Allocation, from, until date.Date) (map[int64]float64, error) {
	ids := make([]int64, len(allocations))
	for i, allocation := range allocations {
		ids[i] = allocation.ID
	}
	records, err := model.Query[models.UsageRecord]().
		WhereIn("allocation_id", ids).
		Where("recorded_on", ">=", from).
		Where("recorded_on", "<", until).
		OrderBy("recorded_on").
		Get(ctx)
	if err != nil {
		return nil, err
	}
	period := map[int64][]models.UsageRecord{}
	for _, record := range records {
		period[record.AllocationID] = append(period[record.AllocationID], record)
	}
	earlier, err := model.Query[models.UsageRecord]().
		WhereIn("allocation_id", ids).
		Where("recorded_on", "<", from).
		GroupBy("allocation_id").
		Select("allocation_id").
		SelectRaw("max(used) as used").
		Get[total](ctx)
	if err != nil {
		return nil, err
	}
	before := map[int64]int64{}
	for _, row := range earlier {
		before[row.AllocationID] = row.Used
	}

	registry, used := plugin.From(ctx), map[int64]float64{}
	for _, allocation := range allocations {
		days := period[allocation.ID]
		resource, installed := registry.Resource(allocation.ResourceType)
		if !installed || resource.Meter == nil || len(days) == 0 {
			continue
		}
		if !resource.Meter.Cumulative {
			for _, record := range days {
				used[allocation.ID] += float64(record.Used) / float64(from.DaysUntil(until))
			}
			continue
		}
		start, known := before[allocation.ID]
		if !known && allocation.StartsOn != nil && allocation.StartsOn.Before(from) {
			// The allocation is older than its records, so the first reading includes use from before the period.
			start = days[0].Used
		}
		used[allocation.ID] = float64(max(days[len(days)-1].Used-start, 0))
	}

	return used, nil
}

type total struct {
	AllocationID int64 `json:"allocation_id"`
	Used         int64 `json:"used"`
}
