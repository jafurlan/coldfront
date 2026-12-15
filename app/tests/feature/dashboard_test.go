// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"net/url"
	"testing"

	"go.laravel.com/broadcast"
	"go.laravel.com/broadcasttest"

	"coldfront.dev/core/live"

	"app/tests"
)

func TestTheDashboardListsWaitingRequests(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	waiting := s.submit(t, client, s.request("1 TB"))
	changing := s.activate(t, client, "2 TB")
	s.askForChange(t, client, changing, change("3 TB", nil))

	client.ActingAs(&s.admin).Get("/").AssertOK().AssertInertia("Dashboard").
		AssertProp("waiting.0.id", waiting).AssertProp("waiting.0.change", false).
		AssertProp("waiting.1.id", changing).AssertProp("waiting.1.change", true).
		AssertProp("slots.aside.0.component", "plugins/storage/SpaceCard")
	client.ActingAs(&s.outsider).Get("/").AssertPropMissing("waiting.0")
}

func TestSearchFindsOnlyWhatTheUserMaySee(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	client.ActingAs(&s.owner).Get("/search?q=simulation").AssertOK().AssertInertia("Search").AssertProp("allocations.0.id", id)
	// The allocation itself doesn't contain its resource's name.
	client.ActingAs(&s.owner).Get("/search?q=RESEARCH").AssertProp("resources.0.name", "Research storage").AssertProp("allocations.0.id", id)
	client.ActingAs(&s.owner).Get("/search?q="+url.QueryEscape(s.project.Name)).AssertProp("projects.0.id", s.project.ID)
	client.ActingAs(&s.owner).Get("/search?q="+url.QueryEscape(s.owner.Email)).AssertProp("people.0.id", s.owner.ID)
	client.ActingAs(&s.owner).Get("/search?q=" + url.QueryEscape(s.outsider.Email)).AssertPropMissing("people.0")
	client.ActingAs(&s.admin).Get("/search?q="+url.QueryEscape(s.outsider.Email)).AssertProp("people.0.id", s.outsider.ID)

	client.ActingAs(&s.outsider).Get("/search?q=research").AssertProp("resources.0.name", "Research storage").AssertPropMissing("allocations.0")
	client.ActingAs(&s.outsider).Get("/search?q=simulation").AssertPropMissing("allocations.0")
	client.ActingAs(&s.outsider).Get("/search?q=" + url.QueryEscape(s.project.Name)).AssertPropMissing("projects.0")
	client.ActingAs(&s.outsider).Get("/search?q=" + url.QueryEscape(s.owner.Email)).AssertPropMissing("people.0")
}

func TestChangesAreBroadcastWithoutData(t *testing.T) {
	client := tests.New(t)
	broadcasts := broadcasttest.New(client)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	broadcasts.AssertBroadcasted(func(_ live.AllocationChanged, b broadcasttest.Broadcast) bool {
		return len(b.Payload()) == 0 && b.Channels[0] == live.Allocation(id) && b.Channels[1] == live.Project(s.project.ID)
	})

	join := func(channel broadcast.Channel) map[string]string {
		return map[string]string{"socket_id": "1.1", "channel_name": channel.String()}
	}
	client.ActingAs(&s.outsider).PostJSON("/broadcasting/auth", join(live.Allocation(id))).AssertForbidden()
	client.ActingAs(&s.outsider).PostJSON("/broadcasting/auth", join(live.Project(s.project.ID))).AssertForbidden()
}
