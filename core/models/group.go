// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import "time"

// Group is a Unix group. Besides its own users, everyone in its projects belongs to it.
type Group struct {
	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	CreatedAt   time.Time `json:"-"`
	UpdatedAt   time.Time `json:"-"`

	Users    []User    `json:"users,omitzero" model:"belongs_to_many,table=group_users"`
	Projects []Project `json:"projects,omitzero" model:"has_many"`
}

func (Group) MorphName() string { return "group" }
