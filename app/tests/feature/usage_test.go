// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"context"
	"testing"

	"go.laravel.com/db"

	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

// filling is a storage client whose use the test sets.
type filling struct {
	storage.DemoClient
	used int64
}

func (c *filling) Usage(context.Context, string, int64) (int64, error) {
	return c.used, nil
}

func TestUsageIsRecordedOnceADayAndForecast(t *testing.T) {
	backend := &filling{used: terabyte}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(backend), slurm.New(slurm.DemoClient{}), allocationsummary.New()})
	s := populate(t, client)
	id := s.activate(t, client, "20 TB")

	client.Command("usage:record").AssertSuccessful()
	backend.used = 2 * terabyte
	client.Command("usage:record").AssertSuccessful()
	client.AssertDatabaseCount("usage_records", 1)
	client.AssertDatabaseHas("usage_records", db.Values{"allocation_id": id, "used": 2 * terabyte, "allowance": 20 * terabyte})
	client.ActingAs(&s.owner).Get("/").AssertPropMissing("runningOut.0")

	for range 8 {
		backend.used += terabyte
		client.Travel(day).Command("usage:record").AssertSuccessful()
	}
	// 10 of 20 TB after 8 days of 1 TB each.
	client.ActingAs(&s.owner).Get("/").AssertProp("runningOut.0.id", id)
	client.ActingAs(&s.owner).Get(allocationPath(id)).AssertProp("usage.unit", "bytes").AssertProp("usage.records.8.used", 10*terabyte)
	client.ActingAs(&s.outsider).Get("/").AssertPropMissing("runningOut.0")
}
