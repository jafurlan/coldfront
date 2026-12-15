// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package coldfront installs ColdFront and its plugins in a Laravel application.
package coldfront

import (
	"context"
	"fmt"
	"html/template"
	"io/fs"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/commands"
	handlers "coldfront.dev/core/handlers/allocations"
	"coldfront.dev/core/handlers/allocationstatuses"
	"coldfront.dev/core/handlers/changelog"
	"coldfront.dev/core/handlers/changerequests"
	"coldfront.dev/core/handlers/changerequeststatuses"
	"coldfront.dev/core/handlers/comments"
	"coldfront.dev/core/handlers/customfields"
	"coldfront.dev/core/handlers/dashboard"
	"coldfront.dev/core/handlers/groups"
	"coldfront.dev/core/handlers/invitations"
	"coldfront.dev/core/handlers/passwords"
	"coldfront.dev/core/handlers/projectmembers"
	"coldfront.dev/core/handlers/projects"
	"coldfront.dev/core/handlers/resources"
	"coldfront.dev/core/handlers/searches"
	"coldfront.dev/core/handlers/sessions"
	"coldfront.dev/core/handlers/tags"
	"coldfront.dev/core/handlers/tenants"
	"coldfront.dev/core/handlers/users"
	"coldfront.dev/core/live"
	"coldfront.dev/core/migrations"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
	"coldfront.dev/core/views"
)

// Install adds ColdFront and plugins to an application's options.
func Install(options *laravel.Options, plugins ...plugin.Plugin) {
	registry := plugin.NewRegistry(plugins...)

	options.Users = append(options.Users, laravel.Users[models.User](models.Users{}))

	options.Packages = append(options.Packages, core{registry})
	for _, p := range plugins {
		options.Packages = append(options.Packages, p)
	}
	// A package can't register searchable models or morphs itself, because laravel.Registrar has no method for them.
	options.Searchable = append(options.Searchable, models.Project{}, models.Allocation{}, models.User{})
	options.Morphs = append(options.Morphs, models.Project{}, models.Allocation{})
	for _, resource := range registry.ResourceTypes() {
		options.Morphs = append(options.Morphs, resource.Model)
	}
	for _, manifest := range registry.Manifests() {
		for _, subject := range manifest.Subjects {
			options.Morphs = append(options.Morphs, subject)
		}
	}
}

type core struct {
	registry *plugin.Registry
}

func (c core) Register(app *laravel.Registrar) error {
	if err := c.registry.Err(); err != nil {
		return fmt.Errorf("coldfront: %w", err)
	}

	for _, manifest := range c.registry.Manifests() {
		if manifest.Frontend == nil {
			continue
		}
		dist, err := fs.Sub(manifest.Frontend, "dist")
		if err != nil {
			return fmt.Errorf("coldfront: plugin %s: %w", manifest.Name, err)
		}
		app.Assets(manifest.Name, dist)
	}

	app.Services(c.registry)
	app.Jobs(allocations.SyncProject{})
	app.Migrations(migrations.All...)
	app.Workflows(allocations.Provision{}, allocations.Deprovision{}, allocations.ApplyChange{})
	app.Listeners(audit.Listeners[models.User]()...)
	app.Listeners(audit.Listeners[models.Group]()...)
	app.Listeners(audit.Listeners[models.Project]()...)
	app.Listeners(audit.Listeners[models.Allocation]()...)
	app.Listeners(audit.Listeners[models.ChangeRequest]()...)
	app.Listeners(audit.Listeners[models.CustomField]()...)
	app.Listeners(audit.Listeners[models.Tenant]()...)
	app.Listeners(audit.Listeners[models.ResourceTenant]()...)
	app.Listeners(audit.Listeners[models.ProjectInvitation]()...)
	app.Listeners(audit.Listeners[models.Comment]()...)
	app.Listeners(audit.Listeners[models.Tag]()...)
	app.Listeners(live.Listeners()...)
	app.Channels(live.Channels)
	app.Commands(commands.All...)
	app.Schedule(commands.Schedule)
	app.Views("coldfront", views.Files)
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
	route.Get("/forgot-password", passwords.Create).Name("password.request")
	route.Post("/forgot-password", passwords.Store)
	route.Get("/reset-password/{token}", passwords.Edit).Name("password.reset")
	route.Post("/reset-password", passwords.Update)

	route.Middleware(middleware.ValidateSignature{}).Group(func(route *routing.Router) {
		route.Get("/invitations/{invitation}", invitations.Show).Name("invitations.show")
		route.Post("/invitations/{invitation}", invitations.Accept)
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Get("/", dashboard.Show).Name("home")
		route.Get("/search", searches.Show).Name("search")

		route.Resource("projects", routing.Resource{
			Index: projects.Index, Create: projects.Create, Store: projects.Store,
			Show: projects.Show, Edit: projects.Edit, Update: projects.Update,
		})
		route.Prefix("/projects/{project}").Name("projects.").Resource("members", routing.Resource{Store: projectmembers.Store, Destroy: projectmembers.Destroy})
		route.Get("/invitations/{invitation}/resume", invitations.Resume).Name("invitations.resume")
		route.Delete("/invitations/{invitation}", invitations.Destroy).Name("invitations.destroy")

		route.Resource("allocations", routing.Resource{
			Index: handlers.Index, Create: handlers.Create, Store: handlers.Store, Show: handlers.Show,
		})
		route.Put("/allocations/{allocation}/status", allocationstatuses.Update).Name("allocations.status.update")
		route.Prefix("/allocations/{allocation}").Name("allocations.").Resource("change-requests", routing.Resource{Create: changerequests.Create, Store: changerequests.Store})

		route.Get("/change-requests", changerequests.Index).Name("change-requests.index")
		route.Put("/change-requests/{change}/status", changerequeststatuses.Update).Name("change-requests.status.update")

		route.Get("/resources", resources.Index).Name("resources.index")
		route.Put("/resources/{type}/{resource}/tenant", resources.Reserve).Name("resources.tenant.update")

		route.Resource("users", routing.Resource{Index: users.Index, Store: users.Store, Edit: users.Edit, Update: users.Update})
		route.Post("/users/{user}/deactivation", users.Deactivate).Name("users.deactivation.store")
		route.Delete("/users/{user}/deactivation", users.Reactivate).Name("users.deactivation.destroy")
		route.Post("/users/{user}/password-link", users.StorePasswordLink).Name("users.password-link.store")
		route.Resource("groups", routing.Resource{Index: groups.Index, Store: groups.Store, Show: groups.Show, Destroy: groups.Destroy})
		route.Prefix("/groups/{group}").Name("groups.").Resource("users", routing.Resource{Store: groups.StoreUser, Destroy: groups.DestroyUser})

		route.Resource("tenants", routing.Resource{
			Index: tenants.Index, Store: tenants.Store, Edit: tenants.Edit, Update: tenants.Update, Destroy: tenants.Destroy,
		})
		route.Prefix("/tenants/{tenant}").Name("tenants.").Resource("managers", routing.Resource{Store: tenants.StoreManager, Destroy: tenants.DestroyManager})

		route.Post("/records/{type}/{record}/comments", comments.Store).Name("comments.store")
		route.Delete("/comments/{comment}", comments.Destroy).Name("comments.destroy")
		route.Put("/records/{type}/{record}/tags", tags.Assign).Name("records.tags.update")
		route.Resource("tags", routing.Resource{Index: tags.Index, Store: tags.Store, Destroy: tags.Destroy})

		route.Get("/change-log", changelog.Index).Name("change-log.index")
		route.Resource("custom-fields", routing.Resource{
			Index: customfields.Index, Store: customfields.Store, Destroy: customfields.Destroy,
			Parameter: "field",
		})
	})
}
