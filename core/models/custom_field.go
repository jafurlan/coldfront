// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/db"
)

// CustomField is a field that an administrator adds to every record of one subject.
type CustomField struct {
	ID        int64             `json:"id"`
	Subject   string            `json:"subject"`
	Name      string            `json:"name"`
	Label     string            `json:"label"`
	Type      string            `json:"type"`
	Required  bool              `json:"required"`
	Options   db.JSON[[]string] `json:"options"`
	CreatedAt time.Time         `json:"created_at"`
	UpdatedAt time.Time         `json:"updated_at"`
}

func (f CustomField) AuditSubject() (string, int64) { return "custom_field", f.ID }
