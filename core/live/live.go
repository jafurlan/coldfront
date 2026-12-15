// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package live tells open pages when their data changes.
package live

import (
	"context"
	"fmt"

	laravel "go.laravel.com"
	"go.laravel.com/broadcast"
	"go.laravel.com/event"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
)

// AllocationChanged carries no data. Pages that receive it load their props again, so each user still sees only what they may see.
type AllocationChanged struct {
	// AllocationID is zero when only the project changed.
	AllocationID int64 `json:"-"`
	ProjectID    int64 `json:"-"`
}

func (e AllocationChanged) BroadcastOn() []broadcast.Channel {
	if e.AllocationID == 0 {
		return []broadcast.Channel{Project(e.ProjectID), Anything()}
	}

	return []broadcast.Channel{Allocation(e.AllocationID), Project(e.ProjectID), Anything()}
}

func Allocation(id int64) broadcast.Channel {
	return broadcast.Private(fmt.Sprintf("coldfront.allocations.%d", id))
}

func Project(id int64) broadcast.Channel {
	return broadcast.Private(fmt.Sprintf("coldfront.projects.%d", id))
}

// Anything is the channel of pages that list allocations. Every signed-in user may listen, which tells them that something changed but not what.
func Anything() broadcast.Channel { return broadcast.Private("coldfront.changes") }

// Props makes every prop load again when an allocation on channel changes.
func Props(channel broadcast.Channel, props inertia.Props) inertia.Props {
	for name, value := range props {
		if prop, ok := value.(*inertia.Prop); ok {
			props[name] = prop.LiveOn(channel, AllocationChanged{})
			continue
		}
		props[name] = inertia.Lazy(func(context.Context) (any, error) { return value, nil }).LiveOn(channel, AllocationChanged{})
	}

	return props
}

func Channels(channel *routing.Channels) {
	channel.Private("coldfront.changes", func(*web.Request, *models.User) (bool, error) { return true, nil })
	channel.Private("coldfront.projects.{project}", func(r *web.Request, user *models.User) (bool, error) {
		project, err := model.FromRoute[models.Project](r, "project")
		if err != nil {
			return false, err
		}

		return true, models.ViewProject(&project)(r, user)
	})
	channel.Private("coldfront.allocations.{allocation}", func(r *web.Request, user *models.User) (bool, error) {
		allocation, err := model.FromRoute[models.Allocation](r, "allocation")
		if err != nil {
			return false, err
		}

		return true, models.ViewAllocation(&allocation)(r, user)
	})
}

func Listeners() []laravel.Listener {
	return []laravel.Listener{
		laravel.Listen(func(ctx context.Context, e model.Created[models.Allocation]) error { return changed(ctx, e.Model) }),
		laravel.Listen(func(ctx context.Context, e model.Updated[models.Allocation]) error { return changed(ctx, e.Model) }),
		laravel.Listen(func(ctx context.Context, e model.Created[models.ChangeRequest]) error {
			return requestChanged(ctx, e.Model)
		}),
		laravel.Listen(func(ctx context.Context, e model.Updated[models.ChangeRequest]) error {
			return requestChanged(ctx, e.Model)
		}),
		laravel.Listen(func(ctx context.Context, e model.Created[models.Comment]) error { return commented(ctx, e.Model) }),
		laravel.Listen(func(ctx context.Context, e model.Deleted[models.Comment]) error { return commented(ctx, e.Model) }),
	}
}

func commented(ctx context.Context, comment models.Comment) error {
	switch comment.CommentableType {
	case models.Project{}.MorphName():
		return event.Dispatch(ctx, AllocationChanged{ProjectID: comment.CommentableID})
	case models.Allocation{}.MorphName():
		allocation, err := model.Find[models.Allocation](ctx, comment.CommentableID)
		if err != nil {
			return err
		}

		return changed(ctx, allocation)
	}

	return nil
}

func changed(ctx context.Context, allocation models.Allocation) error {
	return event.Dispatch(ctx, AllocationChanged{AllocationID: allocation.ID, ProjectID: allocation.ProjectID})
}

func requestChanged(ctx context.Context, change models.ChangeRequest) error {
	allocation, err := model.Find[models.Allocation](ctx, change.AllocationID)
	if err != nil {
		return err
	}

	return changed(ctx, allocation)
}
