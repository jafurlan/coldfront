// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
)

type ChangeStatus string

const (
	ChangeRequested ChangeStatus = "requested"
	ChangeApproved  ChangeStatus = "approved"
	ChangeApplied   ChangeStatus = "applied"
	ChangeDenied    ChangeStatus = "denied"
)

var ChangeStatuses = []ChangeStatus{ChangeRequested, ChangeApproved, ChangeApplied, ChangeDenied}

// Difference is one value that a change request changes, formatted for reading.
type Difference struct {
	Label string `json:"label"`
	From  string `json:"from"`
	To    string `json:"to"`
}

// ChangeRequest asks to change an active allocation. Its resource and project never change.
type ChangeRequest struct {
	ID           int64        `json:"id"`
	AllocationID int64        `json:"allocation_id"`
	RequesterID  int64        `json:"requester_id"`
	Status       ChangeStatus `json:"status"`
	Reason       string       `json:"reason"`
	EndsOn       *date.Date   `json:"ends_on"`
	// Extension holds every value of the allocation's extension, changed or not.
	Extension db.JSON[map[string]any] `json:"extension"`
	// Changes is what the requester saw, so it stays readable when the plugin changes or is removed.
	Changes   db.JSON[[]Difference] `json:"changes"`
	CreatedAt time.Time             `json:"created_at"`
	UpdatedAt time.Time             `json:"updated_at"`

	Allocation *Allocation `json:"allocation,omitzero" model:"belongs_to"`
	Requester  *User       `json:"requester,omitzero" model:"belongs_to"`
}

func (ChangeRequest) MorphName() string { return "change_request" }
