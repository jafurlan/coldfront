// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/billing"
	"coldfront.dev/plugins/catalog"
	"coldfront.dev/plugins/research"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"
)

const terabyte = int64(1) << 40

// recorder is a storage client that fails a set number of times and remembers the quotas it sets.
type recorder struct {
	mu       sync.Mutex
	failures int
	removed  int
	set      []int64
}

func (c *recorder) SetQuota(_ context.Context, _ string, bytes int64) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.failures > 0 {
		c.failures--
		return errors.New("the storage system is down")
	}
	c.set = append(c.set, bytes)

	return nil
}

func (c *recorder) RemoveQuota(context.Context, string) error {
	c.removed++

	return nil
}

func (c *recorder) Usage(context.Context, string, int64) (int64, error) { return terabyte, nil }

// pluginsWith lists the plugins that the site ships, with other backends. A shorter list would leave tables out of the shared test database.
func pluginsWith(space storage.Client, jobs slurm.Client) []plugin.Plugin {
	return []plugin.Plugin{storage.New(space), slurm.New(jobs), catalog.New(), allocationsummary.New(), billing.New("cost_center"), research.New(research.Crossref{}, research.NSF{})}
}

type site struct {
	admin, owner, outsider models.User
	project                models.Project
	resource               storage.Resource
}

func populate(t *testing.T, client *laraveltest.Client) site {
	t.Helper()
	s := site{
		admin:    client.Create(factories.User, factories.Admin),
		owner:    client.Create(factories.User),
		outsider: client.Create(factories.User),
		resource: storage.Resource{Name: "Research storage", RootPath: "/projects", CapacityBytes: 100 * terabyte},
	}
	s.project = client.Create(factories.Project(&s.owner))
	save(t, client, &s.resource)

	return s
}

func save[T any](t *testing.T, client *laraveltest.Client, record *T) {
	t.Helper()
	if err := model.Create(client.Context(), record); err != nil {
		t.Fatal(err)
	}
}

func (s site) request(space string) map[string]any {
	return map[string]any{
		"project_id":    s.project.ID,
		"resource_type": "storage.resource",
		"resource_id":   s.resource.ID,
		"justification": "Simulation output",
		"ends_on":       nil,
		"custom_fields": map[string]any{},
		"extension":     map[string]any{"hard_limit_bytes": space},
	}
}

// submit requests space as the owner and returns the new allocation's ID.
func (s site) submit(t *testing.T, client *laraveltest.Client, request map[string]any) int64 {
	t.Helper()
	client.ActingAs(&s.owner).PostJSON("/allocations", request).AssertValid()
	allocation, err := model.Query[models.Allocation]().OrderByDesc("id").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	return allocation.ID
}

// activate requests and approves space, and returns the active allocation's ID.
func (s site) activate(t *testing.T, client *laraveltest.Client, space string) int64 {
	t.Helper()
	id := s.submit(t, client, s.request(space))
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()

	return id
}

func allocationPath(id int64) string { return fmt.Sprintf("/allocations/%d", id) }

func statusPath(id int64) string { return allocationPath(id) + "/status" }

func projectPath(id int64) string { return fmt.Sprintf("/projects/%d", id) }

func costCenter() models.CustomField {
	return models.CustomField{
		Subject: "allocation", Name: "cost_center", Label: "Cost center", Type: "text", Required: true,
		Options: db.NewJSON([]string{}),
	}
}
