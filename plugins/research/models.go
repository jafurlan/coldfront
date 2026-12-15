// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package research

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/schema"

	"coldfront.dev/core/models"
)

// Publication is shared by every project that lists it.
type Publication struct {
	ID int64
	// DOI is in lower case, because DOIs ignore case. It is nil for works without one.
	DOI       *string
	Title     string
	Authors   db.JSON[[]string]
	Journal   *string
	Year      *int64
	Source    string
	CreatedAt time.Time
	UpdatedAt time.Time

	Projects []models.Project `model:"belongs_to_many,table=research_project_publications"`
}

func (Publication) TableName() string { return "research_publications" }

func (Publication) MorphName() string { return "research.publication" }

// Award is funding, which its number identifies within one agency. It is shared by every project that lists it.
type Award struct {
	ID          int64
	Number      string
	Agency      string
	Title       string
	AmountCents *int64
	StartsOn    *date.Date
	EndsOn      *date.Date
	Source      string
	CreatedAt   time.Time
	UpdatedAt   time.Time

	Projects []models.Project `model:"belongs_to_many,table=research_project_awards"`
}

func (Award) TableName() string { return "research_awards" }

func (Award) MorphName() string { return "research.award" }

var migrations = []db.Migration{
	{Name: "2026_12_18_200000_create_research_publications_tables", Run: createPublicationsTables},
	{Name: "2026_12_18_200100_create_research_awards_tables", Run: createAwardsTables},
}

func createPublicationsTables(ctx context.Context) error {
	err := schema.Create(ctx, "research_publications", func(table *schema.Blueprint) {
		table.ID()
		table.String("doi").Nullable().Unique()
		table.Text("title")
		table.JSONB("authors")
		table.String("journal").Nullable()
		table.BigInteger("year").Nullable()
		table.String("source")
		table.Timestamps()
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "research_project_publications", func(table *schema.Blueprint) {
		table.ForeignID("project_id").Constrained().CascadeOnDelete()
		table.ForeignID("publication_id").References("research_publications").CascadeOnDelete()

		table.Unique("project_id", "publication_id")
	})
}

func createAwardsTables(ctx context.Context) error {
	err := schema.Create(ctx, "research_awards", func(table *schema.Blueprint) {
		table.ID()
		table.String("number")
		table.String("agency")
		table.Text("title")
		table.BigInteger("amount_cents").Nullable()
		table.Date("starts_on").Nullable()
		table.Date("ends_on").Nullable()
		table.String("source")
		table.Timestamps()

		table.Unique("number", "agency")
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "research_project_awards", func(table *schema.Blueprint) {
		table.ForeignID("project_id").Constrained().CascadeOnDelete()
		table.ForeignID("award_id").References("research_awards").CascadeOnDelete()

		table.Unique("project_id", "award_id")
	})
}
