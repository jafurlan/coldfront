// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/db"
)

// AuditEntry holds each changed value as a pair, before and after.
type AuditEntry struct {
	ID          int64                      `json:"id"`
	UserID      *int64                     `json:"user_id"`
	SubjectType string                     `json:"subject_type"`
	SubjectID   int64                      `json:"subject_id"`
	Action      string                     `json:"action"`
	Changes     db.JSON[map[string][2]any] `json:"changes"`
	CreatedAt   time.Time                  `json:"created_at"`

	User *User `json:"user,omitzero" model:"belongs_to"`
}
