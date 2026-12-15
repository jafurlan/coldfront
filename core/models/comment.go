// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"context"
	"time"

	"go.laravel.com/model"
)

// Subject is a record that people can comment on and tag. Plugins implement it on their own models and list those in Manifest.Subjects.
type Subject interface {
	// MorphName is stored in the database, so it must stay the same when the Go type is renamed.
	MorphName() string
	// AuthorizeView decides who may read the comments and add one.
	AuthorizeView(ctx context.Context, user *User) error
	// AuthorizeTag decides who may change the tags.
	AuthorizeTag(ctx context.Context, user *User) error
	// SyncTags calls model.Sync on the model's own tags relationship.
	SyncTags(ctx context.Context, ids []int64) (model.Changes[int64], error)
}

// Decision is what an administrator decided when they wrote a comment.
type Decision string

const (
	ApprovedAllocation Decision = "approved"
	DeniedAllocation   Decision = "denied"
	RevokedAllocation  Decision = "revoked"
	ApprovedChange     Decision = "change_approved"
	DeniedChange       Decision = "change_denied"
)

type Comment struct {
	ID              int64
	CommentableType string
	CommentableID   int64
	UserID          int64
	Body            string
	// Decision is nil for ordinary comments.
	Decision  *Decision
	CreatedAt time.Time
	UpdatedAt time.Time

	User        *User   `model:"belongs_to"`
	Commentable Subject `model:"morph_to"`
}

func (Comment) MorphName() string { return "comment" }

type Tag struct {
	ID        int64     `json:"id"`
	Name      string    `json:"name"`
	Color     string    `json:"color"`
	CreatedAt time.Time `json:"-"`
	UpdatedAt time.Time `json:"-"`
}

func (Tag) MorphName() string { return "tag" }

// TagColors are names that the frontend maps to the theme.
var TagColors = []string{"gray", "blue", "teal", "green", "orange", "red"}
