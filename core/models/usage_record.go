// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/date"
)

// UsageRecord is what an allocation's meter read on one day, in the meter's unit.
type UsageRecord struct {
	ID           int64     `json:"-"`
	AllocationID int64     `json:"-"`
	RecordedOn   date.Date `json:"recorded_on"`
	Used         int64     `json:"used"`
	Allowance    int64     `json:"allowance"`
	CreatedAt    time.Time `json:"-"`
	UpdatedAt    time.Time `json:"-"`
}
