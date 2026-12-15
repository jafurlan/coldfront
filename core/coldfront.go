// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package coldfront installs ColdFront and its plugins in a Laravel application.
package coldfront

import (
	"context"
	"fmt"
	"html/template"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	handlers "coldfront.dev/core/handlers/allocations"
	"coldfront.dev/core/handlers/allocationstatuses"
	"coldfront.dev/core/handlers/changelog"
	"coldfront.dev/core/handlers/changerequests"
	"coldfront.dev/core/handlers/changerequeststatuses"
	"coldfront.dev/core/handlers/customfields"
	"coldfront.dev/core/handlers/projectmembers"
	"coldfront.dev/core/handlers/projects"
	"coldfront.dev/core/handlers/provisionings"
	"coldfront.dev/core/handlers/resources"
	"coldfront.dev/core/handlers/sessions"
	"coldfront.dev/core/migrations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// Install adds ColdFront and plugins to an application's options.
func Install(options *laravel.Options, plugins ...plugin.Plugin) {
	registry := plugin.NewRegistry(plugins...)

	options.Packages = append(options.Packages, core{registry})
	for _, p := range plugins {
		options.Packages = append(options.Packages, p)
	}
	// A package can't register morphs itself, because laravel.Registrar has no method for them.
	options.Morphs = append(options.Morphs, registry.Morphs()...)
}

type core struct {
	registry *plugin.Registry
}

func (c core) Register(app *laravel.Registrar) error {
	if err := c.registry.Err(); err != nil {
		return fmt.Errorf("coldfront: %w", err)
	}

	app.Services(c.registry)
	app.Migrations(migrations.All...)
	app.Workflows(allocations.Provision{}, allocations.Deprovision{}, allocations.ApplyChange{})
	app.Listeners(audit.Listeners[models.Project]()...)
	app.Listeners(audit.Listeners[models.Allocation]()...)
	app.Listeners(audit.Listeners[models.ChangeRequest]()...)
	app.Listeners(audit.Listeners[models.CustomField]()...)
	app.Web(routes)
	app.ViewFuncs(func(ctx context.Context) template.FuncMap {
		return template.FuncMap{"coldfrontHead": func() (template.HTML, error) { return head(ctx) }}
	})

	return nil
}

func routes(route *routing.Router, _ *config.Config) {
	route.Get("/login", sessions.Create).Name("login")
	route.Post("/login", sessions.Store)
	route.Post("/logout", sessions.Destroy).Name("logout")

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Get("/", func(*web.Request) *web.Response { return web.RedirectRoute("projects.index") }).Name("home")

		route.Get("/projects", projects.Index).Name("projects.index")
		route.Get("/projects/create", projects.Create).Name("projects.create")
		route.Post("/projects", projects.Store).Name("projects.store")
		route.Get("/projects/{project}", projects.Show).Name("projects.show")
		route.Get("/projects/{project}/edit", projects.Edit).Name("projects.edit")
		route.Put("/projects/{project}", projects.Update).Name("projects.update")
		route.Post("/projects/{project}/members", projectmembers.Store).Name("projects.members.store")
		route.Delete("/projects/{project}/members/{user}", projectmembers.Destroy).Name("projects.members.destroy")

		route.Get("/resources", resources.Index).Name("resources.index")

		route.Get("/allocations", handlers.Index).Name("allocations.index")
		route.Get("/allocations/create", handlers.Create).Name("allocations.create")
		route.Post("/allocations", handlers.Store).Name("allocations.store")
		route.Get("/allocations/{allocation}", handlers.Show).Name("allocations.show")
		route.Put("/allocations/{allocation}/status", allocationstatuses.Update).Name("allocations.status.update")
		route.Post("/allocations/{allocation}/provisioning", provisionings.Store).Name("allocations.provisioning.store")
		route.Get("/allocations/{allocation}/change-requests/create", changerequests.Create).Name("allocations.change-requests.create")
		route.Post("/allocations/{allocation}/change-requests", changerequests.Store).Name("allocations.change-requests.store")

		route.Get("/change-requests", changerequests.Index).Name("change-requests.index")
		route.Put("/change-requests/{change}/status", changerequeststatuses.Update).Name("change-requests.status.update")

		route.Get("/change-log", changelog.Index).Name("change-log.index")

		route.Get("/custom-fields", customfields.Index).Name("custom-fields.index")
		route.Post("/custom-fields", customfields.Store).Name("custom-fields.store")
		route.Delete("/custom-fields/{field}", customfields.Destroy).Name("custom-fields.destroy")
	})
}
