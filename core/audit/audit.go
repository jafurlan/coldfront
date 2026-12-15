// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package audit records who changed what.
package audit

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
)

// Listeners record every create, update, and delete of T, under its morph name. Changes made with a query's Update or Delete, or with model.InsertMany, dispatch no model events and aren't recorded.
func Listeners[T any]() []laravel.Listener {
	return []laravel.Listener{
		laravel.ListenAtDispatch(func(ctx context.Context, e model.Created[T]) error {
			return Record(ctx, e.Model, "created", nil)
		}),
		laravel.ListenAtDispatch(func(ctx context.Context, e model.Updated[T]) error {
			return Record(ctx, e.Model, "updated", e.Changes)
		}),
		laravel.ListenAtDispatch(func(ctx context.Context, e model.Deleted[T]) error {
			return Record(ctx, e.Model, "deleted", nil)
		}),
	}
}

// Record adds an entry for a change that no model event reports, such as a new member of a project.
func Record[T any](ctx context.Context, subject T, action string, changes []model.Change) error {
	return RecordOn(ctx, model.MorphName[T](), model.Keys([]T{subject})[0].(int64), action, changes)
}

// RecordOn is Record for a subject whose Go type isn't known.
func RecordOn(ctx context.Context, subjectType string, subjectID int64, action string, changes []model.Change) error {
	entry := models.AuditEntry{
		SubjectType: subjectType,
		SubjectID:   subjectID,
		Action:      action,
		CreatedAt:   date.Now(ctx),
	}
	if user := actor(ctx); user != nil {
		entry.UserID = &user.ID
	}

	entry.Changes = db.NewJSON(map[string][2]any{})
	for _, change := range changes {
		switch change.Column {
		case "updated_at":
		case "password":
			// The change log says that it changed, but never holds the hash.
			entry.Changes.V[change.Column] = [2]any{"hidden", "hidden"}
		default:
			entry.Changes.V[change.Column] = [2]any{change.Old, change.New}
		}
	}

	return model.Create(ctx, &entry)
}

// actor returns nil outside requests. It recovers because auth.User panics in jobs and commands, and the framework has no way to ask first.
func actor(ctx context.Context) (user *models.User) {
	defer func() {
		if recover() != nil {
			user = nil
		}
	}()

	return models.CurrentUser(ctx)
}
