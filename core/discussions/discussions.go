// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package discussions loads the comments and tags of a record for its page.
package discussions

import (
	"context"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
)

// Discussion is the props of the Comments and Tags components.
type Discussion struct {
	Type     string       `json:"type"`
	ID       int64        `json:"id"`
	Comments []comment    `json:"comments"`
	Tags     []models.Tag `json:"tags"`
	// Choices lists every tag, for users who may change them, and is nil for the others.
	Choices []models.Tag `json:"choices"`
}

type comment struct {
	ID        int64            `json:"id"`
	Author    string           `json:"author"`
	Body      string           `json:"body"`
	Decision  *models.Decision `json:"decision"`
	CreatedAt time.Time        `json:"created_at"`
	CanDelete bool             `json:"can_delete"`
}

// Of expects T to have a tags relationship, as models.Project does.
func Of[T any](ctx context.Context, subject *T) (Discussion, error) {
	user := models.CurrentUser(ctx)
	discussion := Discussion{Type: model.MorphName[T](), ID: model.Keys([]T{*subject})[0].(int64), Comments: []comment{}}

	records, err := model.Query[models.Comment]().
		WhereEq("commentable_type", discussion.Type).
		WhereEq("commentable_id", discussion.ID).
		With("user").
		OrderBy("id").
		Get(ctx)
	if err != nil {
		return discussion, err
	}
	for _, record := range records {
		discussion.Comments = append(discussion.Comments, comment{
			record.ID, record.User.Name, record.Body, record.Decision, record.CreatedAt, MayDelete(user, &record),
		})
	}
	if discussion.Tags, err = model.Related[models.Tag](subject, "tags").OrderBy("name").Get(ctx); err != nil {
		return discussion, err
	}

	taggable, err := auth.Can(ctx, func(ctx context.Context, user *models.User) error {
		return any(*subject).(models.Subject).AuthorizeTag(ctx, user)
	})
	if err != nil || !taggable {
		return discussion, err
	}
	discussion.Choices, err = model.Query[models.Tag]().OrderBy("name").Get(ctx)

	return discussion, err
}

func MayDelete(user *models.User, comment *models.Comment) bool {
	return user.IsAdmin || comment.UserID == user.ID
}
