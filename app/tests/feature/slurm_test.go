// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"context"
	"fmt"
	"slices"
	"testing"

	"go.laravel.com/db"

	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"

	"app/tests"
)

// scheduler is a Slurm client that keeps accounts in memory.
type scheduler struct {
	accounts map[string]slurm.Account
}

func (c *scheduler) SetAccount(_ context.Context, account slurm.Account) error {
	c.accounts[account.Name] = account

	return nil
}

func (c *scheduler) RemoveAccount(_ context.Context, _, name string) error {
	delete(c.accounts, name)

	return nil
}

func (c *scheduler) UsedCPUMinutes(context.Context, slurm.Account) (int64, error) { return 600, nil }

func TestASlurmAccountFollowsItsAllocation(t *testing.T) {
	backend := &scheduler{accounts: map[string]slurm.Account{}}
	client := tests.NewWith(t, []plugin.Plugin{storage.New(storage.DemoClient{}), slurm.New(backend), allocationsummary.New()})
	s := populate(t, client)
	cluster := slurm.Cluster{Name: "glacier"}
	save(t, client, &cluster)
	partition := slurm.Partition{ClusterID: cluster.ID, Name: "gpu", Nodes: 4, MaxHours: 48, Up: true}
	save(t, client, &partition)
	down := slurm.Partition{ClusterID: cluster.ID, Name: "old", Nodes: 4, MaxHours: 48}
	save(t, client, &down)
	save(t, client, &slurm.QOS{Name: "high", Description: "High"})

	request := s.request("")
	request["resource_type"], request["resource_id"] = "slurm.partition", down.ID
	request["extension"] = map[string]any{"cpu_hours": "100", "qos": "made-up"}
	client.ActingAs(&s.owner).PostJSON("/allocations", request).AssertInvalid("resource_id", "extension.qos")

	request["resource_id"], request["extension"] = partition.ID, map[string]any{"cpu_hours": "100", "qos": "high"}
	id := s.submit(t, client, request)
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()

	name := fmt.Sprintf("coldfront-%d", id)
	account := backend.accounts[name]
	if account.Cluster != "glacier" || account.Partition != "gpu" || account.QOS != "high" || account.CPUMinutes != 6000 {
		t.Fatalf("the account is %+v", account)
	}
	client.ActingAs(&s.owner).Get(allocationPath(id)).AssertProp("slots.aside.0.component", "plugins/slurm/AccountCard")

	members := projectPath(s.project.ID) + "/members"
	client.ActingAs(&s.owner).PostJSON(members, map[string]string{"email": s.outsider.Email}).AssertValid()
	if users := backend.accounts[name].Users; !slices.Equal(users, []string{s.owner.Email, s.outsider.Email}) {
		t.Fatalf("users after adding a member: %v", users)
	}
	client.ActingAs(&s.owner).Delete(fmt.Sprintf("%s/%d", members, s.outsider.ID))
	if users := backend.accounts[name].Users; !slices.Equal(users, []string{s.owner.Email}) {
		t.Fatalf("users after removing a member: %v", users)
	}
	client.AssertDatabaseCount("project_users", 0)

	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "revoked"}).AssertValid()
	if len(backend.accounts) != 0 {
		t.Fatalf("accounts after revoking: %v", backend.accounts)
	}
}

func TestResourcesListEveryPluginsResources(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	s.activate(t, client, "1 TB")

	client.ActingAs(&s.owner).Get("/resources").AssertOK().AssertInertia("Resources/Index").
		AssertProp("groups.0.resources.0.active", 1).
		AssertProp("groups.2.type", "slurm.partition")
	client.ActingAs(&s.outsider).Get("/resources").AssertProp("groups.0.resources.0.active", 0)
}

func TestTheChangeLogIsForAdministrators(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	id := s.submit(t, client, s.request("1 TB"))

	client.ActingAs(&s.owner).Get("/change-log").AssertForbidden()
	client.ActingAs(&s.admin).Get("/change-log?subject=allocation").AssertOK().AssertInertia("ChangeLog/Index").
		AssertProp("entries.data.0.subject_id", id).
		AssertPropMissing("entries.data.1")
	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "storage.quota", "action": "created"})
}
