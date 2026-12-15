// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import "time"

// ProjectInvitation asks someone without an account to join a project. The link in the email is signed, so no token is stored.
type ProjectInvitation struct {
	ID         int64      `json:"id"`
	ProjectID  int64      `json:"-"`
	InviterID  int64      `json:"-"`
	Email      string     `json:"email"`
	ExpiresAt  time.Time  `json:"expires_at"`
	AcceptedAt *time.Time `json:"-"`
	CreatedAt  time.Time  `json:"-"`
	UpdatedAt  time.Time  `json:"-"`

	Project *Project `json:"-" model:"belongs_to"`
	Inviter *User    `json:"-" model:"belongs_to"`
}

func (ProjectInvitation) MorphName() string { return "project_invitation" }
