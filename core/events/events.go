// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package events holds the events that core dispatches for plugins to listen to.
package events

// ProjectMembersChanged follows every change to who belongs to a project.
type ProjectMembersChanged struct {
	ProjectID int64 `json:"project_id"`
}
