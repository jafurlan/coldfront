// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package seeders

import (
	"context"
	"fmt"
	"math"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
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

// use records a reading for each day from one day to another. They grow to what the meter reads today, faster at the end when growth is over 1.
func (s *story) use(allocation *models.Allocation, from, to int, growth float64) {
	if s.err != nil {
		return
	}
	resource, _ := plugin.From(s.ctx).Resource(allocation.ResourceType)
	today, err := resource.Meter.Read(s.ctx, allocation)
	if err != nil {
		s.err = err

		return
	}
	records := make([]models.UsageRecord, 0, from-to+1)
	for daysAgo := from; daysAgo >= to; daysAgo-- {
		share := math.Pow(float64(from-daysAgo)/float64(from-to), growth)
		if !resource.Meter.Cumulative {
			share *= 1 + 0.06*math.Sin(float64(daysAgo-to)/6)
		}
		records = append(records, models.UsageRecord{
			AllocationID: allocation.ID, RecordedOn: *s.day(-daysAgo),
			Used: int64(float64(today.Used) * share), Allowance: today.Allowance,
		})
	}
	s.err = model.InsertMany(s.ctx, records)
}

// allowed changes the allowance of the readings from before a change request.
func (s *story) allowed(allocation *models.Allocation, until int, allowance int64) {
	if s.err != nil {
		return
	}
	_, s.err = model.Query[models.UsageRecord]().
		WhereEq("allocation_id", allocation.ID).
		Where("recorded_on", "<", s.day(-until)).
		Update(s.ctx, db.Values{"allowance": allowance})
}
