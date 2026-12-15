// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package notifications

import (
	"fmt"

	"go.laravel.com/mail"
	"go.laravel.com/notification"

	"coldfront.dev/core/models"
)

// AllocationRequested goes to administrators.
type AllocationRequested struct {
	Subject
	Requester     string
	Justification string
}

func (n AllocationRequested) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s requested %s for %s", n.Requester, n.Resource, n.Project),
		View:    "coldfront::requested",
		Data:    n,
	}}, nil
}

// AllocationDecided has the status approved, denied or revoked.
type AllocationDecided struct {
	Subject
	Status   models.Status
	Reviewer string
	// Comment may be empty.
	Comment string
}

func (n AllocationDecided) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s for %s was %s", n.Resource, n.Project, n.Status),
		View:    "coldfront::decided",
		Data:    n,
	}}, nil
}

// ChangeRequested goes to administrators.
type ChangeRequested struct {
	Subject
	Requester string
	Reason    string
	Changes   []models.Difference
}

func (n ChangeRequested) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s asked to change %s for %s", n.Requester, n.Resource, n.Project),
		View:    "coldfront::change-requested",
		Data:    n,
	}}, nil
}

// ChangeDecided has the status approved or denied.
type ChangeDecided struct {
	Subject
	Status   models.ChangeStatus
	Reviewer string
	// Comment may be empty.
	Comment string
	Changes []models.Difference
}

func (n ChangeDecided) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("The change to %s for %s was %s", n.Resource, n.Project, n.Status),
		View:    "coldfront::change-decided",
		Data:    n,
	}}, nil
}
