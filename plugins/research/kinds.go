// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package research

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/number"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"coldfront.dev/core/audit"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// kind is what differs between publications and awards. The pages are the same.
type kind[T any] struct {
	source Source[T]
	// slug is in the URLs and route names.
	slug, title, singular, empty string
	fields                       []fields.Field
	// parse turns a form's values into a record, or returns the message for one field.
	parse func(values fields.Values) (record T, field, message string)
	// key is how sources name the record.
	key func(record T) string
	// save finds the stored record with the same identity, or creates this one.
	save func(ctx context.Context, record T) (T, error)
	row  func(record T) row
	// projects reads the loaded relationship.
	projects func(record T) []models.Project
}

type row struct {
	ID      int64  `json:"id"`
	Title   string `json:"title"`
	Details string `json:"details"`
	URL     string `json:"url"`
}

const manual = "manual"

var doi = regexp.MustCompile(`^10\.[0-9]{4,9}/\S+$`)

// normalizeDOI accepts a DOI or a doi.org link, and returns an empty string for other text.
func normalizeDOI(text string) string {
	text = strings.ToLower(strings.TrimSpace(text))
	for _, prefix := range []string{"https://", "http://", "dx.", "doi.org/", "doi:"} {
		text = strings.TrimPrefix(text, prefix)
	}
	if text = strings.TrimSpace(text); !doi.MatchString(text) {
		return ""
	}

	return text
}

func publicationKind(source Source[Publication]) kind[Publication] {
	return kind[Publication]{
		source: source,
		slug:   "publications", title: "Publications", singular: "publication", empty: "No publications are listed for this project.",
		fields: []fields.Field{
			{Name: "title", Label: "Title", Type: fields.Text, Required: true},
			{Name: "authors", Label: "Authors", Help: "Separate the names with commas.", Type: fields.Text, Required: true},
			{Name: "journal", Label: "Journal or conference", Type: fields.Text},
			{Name: "year", Label: "Year", Type: fields.Integer, Min: new(int64(1800))},
			{Name: "doi", Label: "DOI", Help: "For example 10.1000/182.", Type: fields.Text},
		},
		parse: func(values fields.Values) (Publication, string, string) {
			record := Publication{Title: text(values, "title"), Journal: optional[string](values, "journal"), Year: optional[int64](values, "year")}
			for name := range strings.SplitSeq(text(values, "authors"), ",") {
				if name = strings.TrimSpace(name); name != "" {
					record.Authors.V = append(record.Authors.V, name)
				}
			}
			if given := text(values, "doi"); given != "" {
				normalized := normalizeDOI(given)
				if normalized == "" {
					return record, "doi", "The DOI must look like 10.1000/182."
				}
				record.DOI = &normalized
			}

			return record, "", ""
		},
		key: func(p Publication) string {
			if p.DOI == nil {
				return ""
			}

			return *p.DOI
		},
		save: func(ctx context.Context, p Publication) (Publication, error) {
			if p.DOI == nil {
				return p, model.Create(ctx, &p)
			}
			saved, _, err := model.FirstOrCreate[Publication](ctx, db.Values{"doi": *p.DOI}, db.Values{
				"title": p.Title, "authors": p.Authors, "journal": p.Journal, "year": p.Year, "source": p.Source,
			})

			return saved, err
		},
		row: func(p Publication) row {
			details := []string{people(p.Authors.V)}
			if p.Journal != nil {
				details = append(details, *p.Journal)
			}
			if p.Year != nil {
				details = append(details, strconv.FormatInt(*p.Year, 10))
			}
			shown := row{ID: p.ID, Title: p.Title, Details: join(details)}
			if p.DOI != nil {
				shown.URL = "https://doi.org/" + (&url.URL{Path: *p.DOI}).EscapedPath()
			}

			return shown
		},
		projects: func(p Publication) []models.Project { return p.Projects },
	}
}

func awardKind(source Source[Award]) kind[Award] {
	return kind[Award]{
		source: source,
		slug:   "awards", title: "Funding", singular: "award", empty: "No funding is listed for this project.",
		fields: []fields.Field{
			{Name: "title", Label: "Title", Type: fields.Text, Required: true},
			{Name: "agency", Label: "Funding agency", Type: fields.Text, Required: true},
			{Name: "number", Label: "Award number", Type: fields.Text, Required: true},
			{Name: "amount", Label: "Amount", Help: "In dollars.", Type: fields.Money},
			{Name: "starts_on", Label: "Start date", Type: fields.Date},
			{Name: "ends_on", Label: "End date", Type: fields.Date},
		},
		parse: func(values fields.Values) (Award, string, string) {
			record := Award{
				Title: text(values, "title"), Agency: text(values, "agency"), Number: text(values, "number"),
				AmountCents: optional[int64](values, "amount"), StartsOn: day(text(values, "starts_on")), EndsOn: day(text(values, "ends_on")),
			}
			if record.StartsOn != nil && record.EndsOn != nil && record.EndsOn.Before(*record.StartsOn) {
				return record, "ends_on", "The end date must be after the start date."
			}

			return record, "", ""
		},
		key: func(a Award) string { return a.Number },
		save: func(ctx context.Context, a Award) (Award, error) {
			saved, _, err := model.FirstOrCreate[Award](ctx, db.Values{"number": a.Number, "agency": a.Agency}, db.Values{
				"title": a.Title, "amount_cents": a.AmountCents, "starts_on": a.StartsOn, "ends_on": a.EndsOn, "source": a.Source,
			})

			return saved, err
		},
		row: func(a Award) row {
			details := []string{a.Agency + " " + a.Number}
			if a.AmountCents != nil {
				details = append(details, number.Cents(*a.AmountCents, "USD"))
			}
			if a.EndsOn != nil {
				details = append(details, "until "+a.EndsOn.Format("January 2006"))
			}
			shown := row{ID: a.ID, Title: a.Title, Details: join(details)}
			if a.Source == (NSF{}).Name() {
				shown.URL = "https://www.nsf.gov/awardsearch/showAward?" + url.Values{"AWD_ID": {a.Number}}.Encode()
			}

			return shown
		},
		projects: func(a Award) []models.Project { return a.Projects },
	}
}

func text(values fields.Values, name string) string {
	value, _ := values[name].(string)

	return value
}

func optional[T any](values fields.Values, name string) *T {
	if value, ok := values[name].(T); ok {
		return &value
	}

	return nil
}

func day(text string) *date.Date {
	if parsed, err := date.Parse(text); err == nil {
		return &parsed
	}

	return nil
}

func people(names []string) string {
	if len(names) > 3 {
		return fmt.Sprintf("%s and %d others", strings.Join(names[:2], ", "), len(names)-2)
	}

	return strings.Join(names, ", ")
}

func join(parts []string) string {
	var filled []string
	for _, part := range parts {
		if part != "" {
			filled = append(filled, part)
		}
	}

	return strings.Join(filled, ", ")
}

func (k kind[T]) path(projectID int64) string {
	return fmt.Sprintf("/research/projects/%d/%s", projectID, k.slug)
}

func (k kind[T]) routes(route *routing.Router) {
	name := "research." + k.slug
	route.Get("/research/"+k.slug, k.index).Name(name + ".index")
	route.Get("/research/projects/{project}/"+k.slug+"/create", k.create).Name(name + ".create")
	route.Post("/research/projects/{project}/"+k.slug, k.store).Name(name + ".store")
	route.Post("/research/projects/{project}/"+k.slug+"/import", k.importOne).Name(name + ".import")
	route.Delete("/research/projects/{project}/"+k.slug+"/{work}", k.destroy).Name(name + ".destroy")
}

func (k kind[T]) of(ctx context.Context, project *models.Project) ([]T, error) {
	return model.Query[T]().WhereRelationEq("projects", "id", project.ID).OrderByDesc("id").Get(ctx)
}

type listed struct {
	row
	Projects []named `json:"projects"`
}

type named struct {
	ID   int64  `json:"id"`
	Name string `json:"name"`
}

// index lists the works of the projects that the user can see, and only those projects.
func (k kind[T]) index(r *web.Request) *web.Response {
	visible := models.ProjectsVisibleTo(models.CurrentUser(r))
	page, err := model.Query[T]().WhereHas("projects", visible).WithQuery("projects", visible).OrderByDesc("id").Paginate(r, r.Page(20))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("plugins/research/All", inertia.Props{
		"title": k.title,
		"works": page.Map(func(work T) listed {
			shown := listed{row: k.row(work)}
			for _, project := range k.projects(work) {
				shown.Projects = append(shown.Projects, named{project.ID, project.Name})
			}

			return shown
		}),
	})
}

func (k kind[T]) editable(r *web.Request) (models.Project, error) {
	project, err := model.FromRoute[models.Project](r, "project")
	if err != nil {
		return project, err
	}

	return project, auth.Authorize(r, models.UpdateProject(&project))
}

type query struct {
	Q string `json:"q"`
}

type found struct {
	row
	Key   string `json:"key"`
	Added bool   `json:"added"`
}

func (k kind[T]) create(r *web.Request) *web.Response {
	project, err := k.editable(r)
	if err != nil {
		return web.Fail(err)
	}
	input, err := r.Query[query]()
	if err != nil {
		return web.Fail(err)
	}
	terms := strings.TrimSpace(input.Q)
	results, failed := []found{}, false
	if terms != "" {
		works, err := k.source.Search(r, terms)
		if err != nil {
			r.Report(fmt.Errorf("research: searching %s: %w", k.source.Name(), err))
			failed = true
		}
		current, err := k.of(r, &project)
		if err != nil {
			return web.Fail(err)
		}
		added := map[string]bool{}
		for _, work := range current {
			added[k.key(work)] = true
		}
		for _, work := range works {
			results = append(results, found{k.row(work), k.key(work), added[k.key(work)]})
		}
	}

	return inertia.Render("plugins/research/Add", inertia.Props{
		"title": "Add " + k.singular, "project": named{project.ID, project.Name}, "path": k.path(project.ID),
		"source": k.source.Name(), "q": terms, "results": results, "failed": failed, "fields": k.fields,
	})
}

// store saves a work that someone entered by hand.
func (k kind[T]) store(r *web.Request) *web.Response {
	project, err := k.editable(r)
	if err != nil {
		return web.Fail(err)
	}
	values, err := plugin.Submitted(r, k.fields)
	if err != nil {
		return web.Fail(err)
	}
	work, field, message := k.parse(values)
	if message != "" {
		return web.Invalid("values."+field, message)
	}
	if err := k.link(r, &project, work, manual); err != nil {
		return web.Fail(err)
	}

	return web.RedirectRoute("projects.show", "project", &project)
}

type imported struct {
	Key string `json:"key"`
}

// importOne asks the source again instead of trusting the details that the browser has.
func (k kind[T]) importOne(r *web.Request) *web.Response {
	project, err := k.editable(r)
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[imported]()
	if err != nil {
		return web.Fail(err)
	}
	work, err := k.source.Find(r, form.Key)
	if errors.Is(err, ErrNotFound) {
		return web.Fail(plugin.Reject(fmt.Sprintf("%s doesn't have that %s.", k.source.Name(), k.singular)))
	}
	if err != nil {
		r.Report(fmt.Errorf("research: reading from %s: %w", k.source.Name(), err))

		return web.Fail(plugin.Reject(fmt.Sprintf("%s didn't answer. Try again, or enter the details by hand.", k.source.Name())))
	}
	if err := k.link(r, &project, work, k.source.Name()); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func (k kind[T]) link(ctx context.Context, project *models.Project, work T, source string) error {
	switch record := any(&work).(type) {
	case *Publication:
		record.Source = source
	case *Award:
		record.Source = source
	}

	return db.Transaction(ctx, func(ctx context.Context) error {
		saved, err := k.save(ctx, work)
		if err != nil {
			return err
		}
		linked, err := model.Related[models.Project](&saved, "projects").WhereEq("projects.id", project.ID).Exists(ctx)
		if err != nil || linked {
			return err
		}
		if err := model.Attach(ctx, &saved, "projects", project.ID); err != nil {
			return err
		}

		return audit.Record(ctx, *project, "updated", []model.Change{{Column: k.singular, New: k.row(saved).Title}})
	})
}

// destroy takes a work off the project. The record stays, because other projects may list it.
func (k kind[T]) destroy(r *web.Request) *web.Response {
	project, err := k.editable(r)
	if err != nil {
		return web.Fail(err)
	}
	work, err := model.FromRoute[T](r, "work")
	if err != nil {
		return web.Fail(err)
	}
	err = db.Transaction(r, func(ctx context.Context) error {
		removed, err := model.Detach(ctx, &work, "projects", project.ID)
		if err != nil || removed == 0 {
			return err
		}

		return audit.Record(ctx, project, "updated", []model.Change{{Column: k.singular, Old: k.row(work).Title}})
	})
	if err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
