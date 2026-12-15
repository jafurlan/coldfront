// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package withoutstorage tests a site that has a different set of plugins. It is a package of its own because laraveltest migrates the database once per test binary, with the first site's migrations.
package withoutstorage_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	laravel "go.laravel.com"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"

	"app/tests"
)

var errBroken = errors.New("broken")

var plugins = []plugin.Plugin{broken{}, allocationsummary.New()}

type broken struct{}

func (broken) Register(*laravel.Registrar) error { return nil }

func (broken) Manifest() plugin.Manifest {
	return plugin.Manifest{Name: "broken", Charts: []plugin.ChartSource{func(context.Context, *models.User) (*plugin.Chart, error) { panic("broken") }}, Slots: []plugin.Slot{
		plugin.OnProject(plugin.Aside, func(context.Context, *models.Project) (*plugin.Component, error) { return nil, errBroken }),
		plugin.OnProject(plugin.Aside, func(context.Context, *models.Project) (*plugin.Component, error) { panic("broken") }),
	}}
}

func TestABrokenPluginSlotLeavesThePageWorking(t *testing.T) {
	client := tests.NewWith(t, plugins)
	owner := client.Create(factories.User)
	project := client.Create(factories.Project(&owner))

	client.ActingAs(&owner).Get(fmt.Sprintf("/projects/%d", project.ID)).AssertOK().
		AssertProp("slots.aside.0.component", "plugins/allocation-summary/Summary").
		AssertPropMissing("slots.aside.1")
	client.AssertReported(errBroken)
	client.ActingAs(&owner).Get("/").LoadDeferredProps().AssertPropMissing("charts.0")
}

func TestAllocationsOutliveTheirPlugin(t *testing.T) {
	client := tests.NewWith(t, plugins)
	owner := client.Create(factories.User)
	project := client.Create(factories.Project(&owner))
	allocation := models.Allocation{
		ProjectID: project.ID, RequesterID: owner.ID, ResourceType: "storage.resource", ResourceID: 7,
		Status: models.Active, CustomFields: db.NewJSON(map[string]any{}),
	}
	if err := model.Create(client.Context(), &allocation); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&owner).Get("/allocations").AssertOK().AssertInertia("Allocations/Index").
		AssertProp("allocations.data.0.available", false).
		AssertProp("allocations.data.0.resource_type", "storage.resource")
	client.ActingAs(&owner).Get(fmt.Sprintf("/allocations/%d", allocation.ID)).AssertOK().
		AssertProp("summary.available", false)
	client.ActingAs(&owner).Get(fmt.Sprintf("/projects/%d", project.ID)).AssertOK().
		AssertProp("allocations.0.available", false)
}

func TestPluginsCannotShareAName(t *testing.T) {
	if err := plugin.NewRegistry(broken{}, broken{}).Err(); err == nil {
		t.Fatal("two plugins with one name were accepted")
	}
}
