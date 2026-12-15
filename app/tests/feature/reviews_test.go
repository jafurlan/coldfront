// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/notificationtest"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"
	"coldfront.dev/core/notifications"

	"app/tests"
)

func TestADecisionIsExplainedAndEmailed(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
	s := populate(t, client)
	retired := client.Create(factories.User, factories.Admin, func(user *models.User) { user.DeactivatedAt = new(date.Now(client.Context())) })

	id := s.submit(t, client, s.request("1 TB"))
	sent.AssertSentTo[notifications.AllocationRequested](&s.admin)
	sent.AssertNotSentTo[notifications.AllocationRequested](&retired)
	sent.AssertSentTimes[notifications.AllocationRequested](1)

	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "denied", "comment": " Use the space you have. "}).AssertValid()
	sent.AssertSentTo(&s.owner, func(sent notificationtest.Sent[notifications.AllocationDecided]) bool {
		return sent.Notification.Status == models.Denied && sent.Notification.Comment == "Use the space you have."
	})
	client.ActingAs(&s.owner).Get(allocationPath(id)).
		AssertProp("discussion.comments.0.body", "Use the space you have.").
		AssertProp("discussion.comments.0.decision", "denied").
		AssertProp("discussion.comments.0.author", s.admin.Name)
}

func TestOnlyANewDecisionSendsAnEmail(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "revoked", "comment": "Too soon"}).AssertInvalid("rejection")
	client.AssertDatabaseEmpty("comments")
	sent.AssertNotSent[notifications.AllocationDecided]()

	for range 2 {
		client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "denied"}).AssertValid()
	}
	client.AssertDatabaseEmpty("comments")
	sent.AssertSentTimes[notifications.AllocationDecided](1)
}

func TestAChangeDecisionIsExplainedAndEmailed(t *testing.T) {
	client := tests.New(t)
	sent := notificationtest.New(client)
	s := populate(t, client)
	id := s.activate(t, client, "1 TB")
	status := s.askForChange(t, client, id, change("2 TB", nil))
	sent.AssertSentTo(&s.admin, func(sent notificationtest.Sent[notifications.ChangeRequested]) bool {
		return sent.Notification.Changes[0].To == "2 TB"
	})

	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved", "comment": "Fine for this year"}).AssertValid()
	sent.AssertSentTo(&s.owner, func(sent notificationtest.Sent[notifications.ChangeDecided]) bool {
		return sent.Notification.Status == models.ChangeApproved && sent.Notification.Comment == "Fine for this year"
	})
	client.AssertDatabaseHas("comments", db.Values{"commentable_type": "allocation", "commentable_id": id, "decision": "change_approved"})
}
