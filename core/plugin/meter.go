// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"context"

	"coldfront.dev/core/models"
)

type Unit string

const (
	Bytes    Unit = "bytes"
	CPUHours Unit = "cpu_hours"
)

// Meter measures how much of an allocation is used. ColdFront reads it every night and keeps the readings, so other plugins can use them without knowing this one.
type Meter struct {
	Label string
	Unit  Unit
	// Cumulative is true for use that only adds up, such as CPU hours, and false for use that also goes down, such as space.
	Cumulative bool
	Read       func(ctx context.Context, allocation *models.Allocation) (Reading, error)
}

type Reading struct {
	Used      int64
	Allowance int64
}
