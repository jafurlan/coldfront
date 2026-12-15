// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package seeders

import (
	"context"
	"fmt"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

// story seeds events in the order they happened. After the first error it does nothing, and err holds that error.
type story struct {
	ctx   context.Context
	began time.Time
	err   error
}

// on does something as user, or as a background job when user is nil, and dates its audit entries daysAgo.
func (s *story) on(daysAgo int, user *models.User, do func(ctx context.Context) error) {
	if s.err != nil {
		return
	}
	ctx := s.ctx
	if user != nil {
		ctx = auth.WithUser(ctx, user)
	}
	if err := do(ctx); err != nil {
		s.err = fmt.Errorf("seeding what happened %d days ago: %w", daysAgo, err)

		return
	}
	// Earlier events already moved their entries into the past, so this finds only the new ones.
	_, s.err = db.Table("audit_entries").Where("created_at", ">=", s.began).Update(ctx, db.Values{"created_at": s.past(daysAgo)})
}

func (s *story) past(daysAgo int) time.Time { return s.began.AddDate(0, 0, -daysAgo) }

func (s *story) day(daysFromNow int) *date.Date { return new(date.Of(s.past(-daysFromNow))) }

func (s *story) project(daysAgo int, owner *models.User, name, description string, custom map[string]any) *models.Project {
	project := &models.Project{
		OwnerID: owner.ID, Name: name, Description: &description, CustomFields: db.NewJSON(custom), CreatedAt: s.past(daysAgo),
	}
	s.on(daysAgo, owner, func(ctx context.Context) error { return model.Create(ctx, project) })

	return project
}

func (s *story) join(daysAgo int, project *models.Project, owner, member *models.User) {
	s.on(daysAgo, owner, func(ctx context.Context) error {
		if err := model.Attach(ctx, project, "members", member.ID); err != nil {
			return err
		}

		return audit.Record(ctx, *project, "updated", []model.Change{{Column: "member", New: member.Email}})
	})
}

func (s *story) leave(daysAgo int, project *models.Project, owner, member *models.User) {
	s.on(daysAgo, owner, func(ctx context.Context) error {
		if _, err := model.Detach(ctx, project, "members", member.ID); err != nil {
			return err
		}

		return audit.Record(ctx, *project, "updated", []model.Change{{Column: "member", Old: member.Email}})
	})
}

// request fills in the rest of allocation and sends it.
func (s *story) request(daysAgo int, user *models.User, project *models.Project, values fields.Values, allocation models.Allocation) *models.Allocation {
	allocation.ProjectID, allocation.RequesterID, allocation.CreatedAt = project.ID, user.ID, s.past(daysAgo)
	s.on(daysAgo, user, func(ctx context.Context) error { return allocations.Request(ctx, &allocation, values) })

	return &allocation
}

// decide saves the status without starting a workflow, so the demo data is complete even when no queue worker runs.
func (s *story) decide(daysAgo int, admin *models.User, allocation *models.Allocation, status models.Status) {
	s.on(daysAgo, admin, func(ctx context.Context) error { return model.Update(ctx, allocation, db.Values{"status": status}) })
}

func (s *story) activate(daysAgo int, admin *models.User, allocation *models.Allocation) {
	s.decide(daysAgo, admin, allocation, models.Approved)
	s.on(daysAgo, nil, func(ctx context.Context) error {
		return model.Update(ctx, allocation, db.Values{"status": models.Active, "starts_on": s.day(-daysAgo)})
	})
}

func (s *story) change(daysAgo int, user *models.User, allocation *models.Allocation, endsOn *date.Date, values fields.Values, reason string) *models.ChangeRequest {
	change := &models.ChangeRequest{
		AllocationID: allocation.ID, RequesterID: user.ID, EndsOn: endsOn, Reason: reason, CreatedAt: s.past(daysAgo),
	}
	s.on(daysAgo, user, func(ctx context.Context) error { return allocations.RequestChange(ctx, change, values) })

	return change
}
