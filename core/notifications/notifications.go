// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package notifications holds the emails that ColdFront sends.
package notifications

import (
	"fmt"

	"go.laravel.com/mail"
	"go.laravel.com/notification"

	"coldfront.dev/core/models"
)

// Subject is the allocation that an email is about.
type Subject struct {
	AllocationID int64
	Resource     string
	Project      string
}

type Ending struct {
	Subject
	EndsOn string
}

type AllocationEndsSoon struct {
	Ending
	Days int
}

func (n AllocationEndsSoon) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s for %s ends on %s", n.Resource, n.Project, n.EndsOn),
		View:    "coldfront::ends-soon",
		Data:    n,
	}}, nil
}

type AllocationExpired struct {
	Ending
}

func (n AllocationExpired) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s for %s has ended", n.Resource, n.Project),
		View:    "coldfront::expired",
		Data:    n,
	}}, nil
}

type ProjectInvited struct {
	Project   string
	Inviter   string
	URL       string
	ExpiresOn string
}

func (n ProjectInvited) Messages(notification.Routes) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("%s invited you to %s", n.Inviter, n.Project),
		View:    "coldfront::invitation",
		Data:    n,
	}}, nil
}
