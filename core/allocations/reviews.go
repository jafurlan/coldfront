// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"slices"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/notification"

	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"
)

var decisions = map[models.Status]models.Decision{
	models.Approved: models.ApprovedAllocation,
	models.Denied:   models.DeniedAllocation,
	models.Revoked:  models.RevokedAllocation,
}

var changeDecisions = map[models.ChangeStatus]models.Decision{
	models.ChangeApproved: models.ApprovedChange,
	models.ChangeDenied:   models.DeniedChange,
}

// Review is Transition for an administrator. It adds their comment to the allocation and emails the decision, but no email goes out when the status stays the same.
func Review(ctx context.Context, reviewer *models.User, id int64, to models.Status, comment string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		allocation, changed, err := transition(ctx, id, to)
		if err != nil {
			return err
		}
		if err := explain(ctx, reviewer, &allocation, decisions[to], comment); err != nil || !changed {
			return err
		}
		people, subject, err := audience(ctx, &allocation)
		if err != nil {
			return err
		}

		return notification.QueueAll(ctx, notifications.AllocationDecided{
			Subject: subject, Status: to, Reviewer: reviewer.Name, Comment: comment,
		}, without(people, reviewer.ID))
	})
}

// ReviewChange is DecideChange for an administrator, with the same comment and email as Review.
func ReviewChange(ctx context.Context, reviewer *models.User, id int64, to models.ChangeStatus, comment string) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		change, changed, err := decideChange(ctx, id, to)
		if err != nil {
			return err
		}
		if err := model.Load(ctx, &change, "allocation"); err != nil {
			return err
		}
		if err := explain(ctx, reviewer, change.Allocation, changeDecisions[to], comment); err != nil || !changed {
			return err
		}
		people, subject, err := audience(ctx, change.Allocation, change.RequesterID)
		if err != nil {
			return err
		}

		return notification.QueueAll(ctx, notifications.ChangeDecided{
			Subject: subject, Status: to, Reviewer: reviewer.Name, Comment: comment, Changes: change.Changes.V,
		}, without(people, reviewer.ID))
	})
}

func explain(ctx context.Context, reviewer *models.User, allocation *models.Allocation, decision models.Decision, body string) error {
	if body == "" {
		return nil
	}

	return model.Create(ctx, &models.Comment{
		CommentableType: allocation.MorphName(), CommentableID: allocation.ID, UserID: reviewer.ID, Body: body, Decision: &decision,
	})
}

// AnnounceRequest tells the administrators that an allocation waits for a decision.
func AnnounceRequest(ctx context.Context, requester *models.User, allocation *models.Allocation) error {
	_, subject, err := audience(ctx, allocation)
	if err != nil {
		return err
	}
	reviewers, err := reviewers(ctx, requester)
	if err != nil {
		return err
	}

	return notification.QueueAll(ctx, notifications.AllocationRequested{
		Subject: subject, Requester: requester.Name, Justification: allocation.Justification,
	}, reviewers)
}

// AnnounceChange tells the administrators that a change request waits for a decision.
func AnnounceChange(ctx context.Context, requester *models.User, allocation *models.Allocation, change *models.ChangeRequest) error {
	_, subject, err := audience(ctx, allocation)
	if err != nil {
		return err
	}
	reviewers, err := reviewers(ctx, requester)
	if err != nil {
		return err
	}

	return notification.QueueAll(ctx, notifications.ChangeRequested{
		Subject: subject, Requester: requester.Name, Reason: change.Reason, Changes: change.Changes.V,
	}, reviewers)
}

func reviewers(ctx context.Context, requester *models.User) ([]models.User, error) {
	return model.Query[models.User]().
		WhereEq("is_admin", true).
		WhereNull("deactivated_at").
		Where("id", "!=", requester.ID).
		OrderBy("id").
		Get(ctx)
}

// audience returns what emails say about the allocation and who gets them: the project's owner, and the allocation's requester and the others if they are still in the project.
func audience(ctx context.Context, allocation *models.Allocation, others ...int64) ([]models.User, notifications.Subject, error) {
	project, err := model.Query[models.Project]().WhereEq("id", allocation.ProjectID).With("owner", "members").First(ctx)
	if err != nil {
		return nil, notifications.Subject{}, err
	}
	loaded := []models.Allocation{*allocation}
	if err := LoadResources(ctx, loaded); err != nil {
		return nil, notifications.Subject{}, err
	}
	concerned := append([]int64{project.OwnerID, allocation.RequesterID}, others...)
	people := slices.DeleteFunc(project.ActiveUsers(), func(user models.User) bool { return !slices.Contains(concerned, user.ID) })

	return people, notifications.Subject{
		AllocationID: allocation.ID, Resource: NewRow(ctx, loaded[0]).Resource, Project: project.Name,
	}, nil
}

func without(people []models.User, id int64) []models.User {
	return slices.DeleteFunc(people, func(user models.User) bool { return user.ID == id })
}
