// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"context"
	"slices"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
)

type Project struct {
	ID           int64                   `json:"id"`
	OwnerID      int64                   `json:"owner_id"`
	TenantID     *int64                  `json:"tenant_id"`
	GroupID      *int64                  `json:"group_id"`
	Name         string                  `json:"name" search:"text"`
	Description  *string                 `json:"description" search:"text"`
	CustomFields db.JSON[map[string]any] `json:"custom_fields"`
	CreatedAt    time.Time               `json:"created_at"`
	UpdatedAt    time.Time               `json:"updated_at"`

	Owner       *User        `json:"owner,omitzero" model:"belongs_to"`
	Group       *Group       `json:"group,omitzero" model:"belongs_to"`
	Members     []User       `json:"members,omitzero" model:"belongs_to_many,table=project_users"`
	Allocations []Allocation `json:"allocations,omitzero" model:"has_many"`
	Tags        []Tag        `json:"tags,omitzero" model:"morph_to_many,name=taggable"`

	AllocationsCount *int `json:"allocations_count,omitzero" model:"count"`
}

// ActiveUsers returns the owner and the members who may use what the project has. It expects both to be loaded.
func (p Project) ActiveUsers() []User {
	return slices.DeleteFunc(append([]User{*p.Owner}, p.Members...), func(user User) bool { return user.DeactivatedAt != nil })
}

func (Project) MorphName() string { return "project" }

func (p Project) AuthorizeView(ctx context.Context, user *User) error {
	return ViewProject(&p)(ctx, user)
}

func (p Project) AuthorizeTag(ctx context.Context, user *User) error {
	return UpdateProject(&p)(ctx, user)
}

func (p Project) SyncTags(ctx context.Context, ids []int64) (model.Changes[int64], error) {
	return model.Sync(ctx, &p, "tags", ids)
}

// ProjectsVisibleTo keeps the projects that user owns, belongs to, or sees as the manager of a tenant, or every project for an administrator.
func ProjectsVisibleTo(user *User) func(*model.Builder[Project]) *model.Builder[Project] {
	return func(q *model.Builder[Project]) *model.Builder[Project] {
		if user.IsAdmin {
			return q
		}

		return q.WhereGroup(func(q *model.Builder[Project]) *model.Builder[Project] {
			return q.WhereEq("owner_id", user.ID).OrWhereRelationEq("members", "id", user.ID).OrWhereRaw(managed, user.ID)
		})
	}
}

func ViewProject(project *Project) auth.Ability[User] {
	return func(ctx context.Context, user *User) error {
		visible, err := model.Query[Project]().WhereEq("id", project.ID).Scope(ProjectsVisibleTo(user)).Exists(ctx)
		if err != nil {
			return err
		}
		if !visible {
			return auth.DenyAsNotFound()
		}

		return nil
	}
}

func UpdateProject(project *Project) auth.Ability[User] {
	return func(ctx context.Context, user *User) error {
		if err := ViewProject(project)(ctx, user); err != nil {
			return err
		}

		return auth.Allow(user.IsAdmin || user.ID == project.OwnerID)
	}
}
