// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package allocations

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/notification"

	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"
)

// EndingSoon is how many days before its end date an allocation counts as ending soon.
const EndingSoon = 30

// reminders lists how many days before the end date people are told, shortest first.
var reminders = []int{1, 7, EndingSoon}

// Expire closes the active allocations whose last day has passed and returns how many it closed. An allocation with an open change request stays active until someone decides, because the request may renew it.
func Expire(ctx context.Context) (int, error) {
	today := date.Today(ctx)

	return eachActive(ctx, "ends_on", "<", today, func(ctx context.Context, allocation *models.Allocation) (bool, error) {
		if allocation.EndsOn == nil || !allocation.EndsOn.Before(today) {
			return false, nil
		}
		if err := Transition(ctx, allocation.ID, models.Expired); err != nil {
			return false, err
		}
		people, subject, err := audience(ctx, allocation)
		if err != nil {
			return false, err
		}

		return true, notification.QueueAll(ctx, notifications.AllocationExpired{Ending: ending(subject, allocation)}, people)
	})
}

// Remind tells people about allocations that end soon and returns how many allocations that was. Each reminder goes out once for each end date.
func Remind(ctx context.Context) (int, error) {
	today := date.Today(ctx)

	return eachActive(ctx, "ends_on", "<=", today.AddDays(EndingSoon), func(ctx context.Context, allocation *models.Allocation) (bool, error) {
		if allocation.EndsOn == nil || allocation.EndsOn.Before(today) {
			return false, nil
		}
		left := today.DaysUntil(*allocation.EndsOn)
		// The shortest reminder that is due covers the longer ones, so a missed night doesn't send two.
		due := slices.IndexFunc(reminders, func(days int) bool { return left <= days })
		if due < 0 {
			return false, nil
		}
		_, created, err := model.FirstOrCreate[models.EndReminder](ctx, db.Values{
			"allocation_id": allocation.ID, "ends_on": *allocation.EndsOn, "days": reminders[due],
		}, nil)
		if err != nil || !created {
			return false, err
		}
		people, subject, err := audience(ctx, allocation)
		if err != nil {
			return false, err
		}

		return true, notification.QueueAll(ctx, notifications.AllocationEndsSoon{Ending: ending(subject, allocation), Days: left}, people)
	})
}

// eachActive calls do for the matching active allocations without an open change request, each in its own transaction that locks the allocation. One failure doesn't stop the others.
func eachActive(ctx context.Context, column, operator string, value any, do func(context.Context, *models.Allocation) (bool, error)) (int, error) {
	matching, err := model.Query[models.Allocation]().WhereEq("status", models.Active).Where(column, operator, value).OrderBy("id").Get(ctx)
	if err != nil {
		return 0, err
	}
	done := 0
	var failed error
	for _, match := range matching {
		counted := false
		err := db.Transaction(ctx, func(ctx context.Context) error {
			allocation, err := model.Query[models.Allocation]().WhereEq("id", match.ID).LockForUpdate().First(ctx)
			if err != nil || allocation.Status != models.Active {
				return err
			}
			open, err := OpenChange(ctx, allocation.ID)
			if err != nil || open != nil {
				return err
			}
			counted, err = do(ctx, &allocation)

			return err
		})
		if err != nil {
			failed = errors.Join(failed, fmt.Errorf("allocation %d: %w", match.ID, err))
		} else if counted {
			done++
		}
	}

	return done, failed
}

func ending(subject notifications.Subject, allocation *models.Allocation) notifications.Ending {
	return notifications.Ending{Subject: subject, EndsOn: allocation.EndsOn.Format("January 2, 2006")}
}
