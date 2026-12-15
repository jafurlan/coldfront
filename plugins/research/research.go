// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package research is a ColdFront plugin that records the publications and funding of projects.
package research

import (
	"context"
	"embed"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

//go:embed dist
var files embed.FS

type research struct {
	publications kind[Publication]
	awards       kind[Award]
}

// New takes the services that users search. Any other publication or award can be entered by hand.
func New(publications Source[Publication], awards Source[Award]) plugin.Plugin {
	return research{publicationKind(publications), awardKind(awards)}
}

func (p research) Register(app *laravel.Registrar) error {
	app.Migrations(migrations...)
	app.Listeners(audit.Listeners[Publication]()...)
	app.Listeners(audit.Listeners[Award]()...)
	app.Web(func(route *routing.Router, _ *config.Config) {
		route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
			p.publications.routes(route)
			p.awards.routes(route)
		})
	})

	return nil
}

func (p research) Manifest() plugin.Manifest {
	return plugin.Manifest{
		Name:     "research",
		Frontend: files,
		Nav: []plugin.NavItem{
			{Label: "Publications", Route: "research.publications.index"},
			{Label: "Funding", Route: "research.awards.index"},
		},
		Slots:  []plugin.Slot{plugin.OnProject(plugin.Main, p.publications.card), plugin.OnProject(plugin.Main, p.awards.card)},
		Charts: []plugin.ChartSource{publicationsByYear, fundingByYear},
	}
}

// card lists a project's works, and lets its owner change the list.
func (k kind[T]) card(ctx context.Context, project *models.Project) (*plugin.Component, error) {
	works, err := k.of(ctx, project)
	if err != nil {
		return nil, err
	}
	mayEdit, err := auth.Can(ctx, models.UpdateProject(project))
	if err != nil || len(works) == 0 && !mayEdit {
		return nil, err
	}
	rows := make([]row, len(works))
	for i, work := range works {
		rows[i] = k.row(work)
	}

	return &plugin.Component{Name: "plugins/research/Works", Props: map[string]any{
		"title": k.title, "empty": k.empty, "works": rows, "canEdit": mayEdit, "path": k.path(project.ID),
	}}, nil
}
