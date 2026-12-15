// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"context"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
)

type Status string

const (
	Requested Status = "requested"
	Approved  Status = "approved"
	Denied    Status = "denied"
	Active    Status = "active"
	Revoked   Status = "revoked"
	Expired   Status = "expired"
)

var Statuses = []Status{Requested, Approved, Denied, Active, Revoked, Expired}

// Closed reports whether the allocation was taken away again after it was active.
func (s Status) Closed() bool { return s == Revoked || s == Expired }

// Resource is anything an allocation grants access to. Plugins implement it on their own models.
type Resource interface {
	ResourceName() string
	// MorphName is stored in the database, so it must stay the same when the Go type is renamed.
	MorphName() string
}

type Allocation struct {
	ID            int64                   `json:"id"`
	ProjectID     int64                   `json:"project_id" search:"filterable"`
	RequesterID   int64                   `json:"requester_id"`
	ResourceType  string                  `json:"resource_type"`
	ResourceID    int64                   `json:"resource_id"`
	Status        Status                  `json:"status"`
	Justification string                  `json:"justification" search:"text"`
	StartsOn      *date.Date              `json:"starts_on"`
	EndsOn        *date.Date              `json:"ends_on"`
	CustomFields  db.JSON[map[string]any] `json:"custom_fields"`
	CreatedAt     time.Time               `json:"created_at"`
	UpdatedAt     time.Time               `json:"updated_at"`

	Project   *Project `json:"project,omitzero" model:"belongs_to"`
	Requester *User    `json:"requester,omitzero" model:"belongs_to"`
	Resource  Resource `json:"-" model:"morph_to"`
	Tags      []Tag    `json:"-" model:"morph_to_many,name=taggable"`
}

func (Allocation) MorphName() string { return "allocation" }

func (a Allocation) AuthorizeView(ctx context.Context, user *User) error {
	return ViewAllocation(&a)(ctx, user)
}

func (a Allocation) AuthorizeTag(ctx context.Context, user *User) error {
	project, err := model.Find[Project](ctx, a.ProjectID)
	if err != nil {
		return err
	}

	return UpdateProject(&project)(ctx, user)
}

func (a Allocation) SyncTags(ctx context.Context, ids []int64) (model.Changes[int64], error) {
	return model.Sync(ctx, &a, "tags", ids)
}

func AllocationsVisibleTo(user *User) func(*model.Builder[Allocation]) *model.Builder[Allocation] {
	return func(q *model.Builder[Allocation]) *model.Builder[Allocation] {
		if user.IsAdmin {
			return q
		}

		return q.WhereHas("project", ProjectsVisibleTo(user))
	}
}

func ViewAllocation(allocation *Allocation) auth.Ability[User] {
	return func(ctx context.Context, user *User) error {
		return ViewProject(&Project{ID: allocation.ProjectID})(ctx, user)
	}
}
