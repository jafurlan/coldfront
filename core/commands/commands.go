// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package commands holds the work that ColdFront does every night.
package commands

import (
	"context"
	"errors"

	laravel "go.laravel.com"
	"go.laravel.com/console"
	"go.laravel.com/schedule"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/usage"
)

var All = []laravel.Command{RecordUsage{}, EndAllocations{}}

func Schedule(_ context.Context, s *schedule.Schedule) {
	s.Command(RecordUsage{}.Name()).DailyAt("01:00").OnOneRunner()
	s.Command(EndAllocations{}.Name()).DailyAt("06:00").OnOneRunner()
}

type RecordUsage struct{}

func (RecordUsage) Name() string        { return "usage:record" }
func (RecordUsage) Description() string { return "Record how much of each active allocation is used" }

func (RecordUsage) Run(ctx context.Context, c *console.Console) error {
	recorded, err := usage.Record(ctx)
	c.Successf("Recorded the use of %d allocations.", recorded)

	return err
}

type EndAllocations struct{}

func (EndAllocations) Name() string { return "allocations:end" }
func (EndAllocations) Description() string {
	return "Email people about allocations that end soon and close the ones that have ended"
}

func (EndAllocations) Run(ctx context.Context, c *console.Console) error {
	expired, failed := allocations.Expire(ctx)
	reminded, err := allocations.Remind(ctx)
	c.Successf("Closed %d allocations and sent reminders for %d.", expired, reminded)

	return errors.Join(failed, err)
}
