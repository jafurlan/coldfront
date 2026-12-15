// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/date"
)

// EndReminder records that people were told about an end date. It holds the date, so a new end date gets new reminders.
type EndReminder struct {
	ID           int64
	AllocationID int64
	EndsOn       date.Date
	// Days is how long before the end date the reminder was due.
	Days      int
	CreatedAt time.Time
	UpdatedAt time.Time
}
