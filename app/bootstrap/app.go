// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package bootstrap

import (
	"maps"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"coldfront.dev/core"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return OptionsWith(Plugins()...)
}

func OptionsWith(plugins ...plugin.Plugin) laravel.Options {
	options := laravel.Options{
		Routes: laravel.Routes{
			Web:    routes.Web,
			Health: "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Web.Append(auth.Session[models.User]{})

			m.Web.Append(inertia.Middleware{
				Share:     share,
				Version:   coldfront.Version,
				ErrorPage: "Error",
			})
		},
		Views: resources.Views,

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands: commands.All,
		Schedule: commands.Schedule,

		Services: laravel.BuildServices(services.New),
	}
	coldfront.Install(&options, plugins...)

	return options
}

func share(r *web.Request) (inertia.Props, error) {
	props, err := coldfront.Share(r)
	if err != nil {
		return nil, err
	}
	maps.Copy(props, inertia.Props{"name": config.From(r).App.Name})

	return props, nil
}
