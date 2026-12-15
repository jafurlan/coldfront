// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/schema"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// Rate is the price of one billing unit of a resource. See units.
type Rate struct {
	ID           int64
	ResourceType string
	ResourceID   int64
	PriceCents   int64
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

func (Rate) TableName() string { return "billing_rates" }

func (Rate) MorphName() string { return "billing.rate" }

// Statement is what a project owes for one month. It never changes after it is issued.
type Statement struct {
	ID        int64
	ProjectID int64
	// Month is the first day of the month.
	Month      date.Date
	TotalCents int64
	CreatedAt  time.Time
	UpdatedAt  time.Time

	Project *models.Project `model:"belongs_to"`
	Lines   []Line          `model:"has_many,foreign_key=statement_id"`
}

func (Statement) TableName() string { return "billing_statements" }

// Line copies the name, price, and cost center, so later edits don't change issued statements.
type Line struct {
	ID           int64
	StatementID  int64
	AllocationID int64
	Resource     string
	CostCenter   string
	// Quantity is in the meter's unit.
	Quantity    float64
	Unit        plugin.Unit
	PriceCents  int64
	AmountCents int64
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

func (Line) TableName() string { return "billing_lines" }

var migrations = []db.Migration{
	{Name: "2026_12_17_100000_create_billing_rates_table", Run: createRatesTable},
	{Name: "2026_12_17_100100_create_billing_statements_table", Run: createStatementsTable},
	{Name: "2026_12_17_100200_create_billing_lines_table", Run: createLinesTable},
}

func createRatesTable(ctx context.Context) error {
	return schema.Create(ctx, "billing_rates", func(table *schema.Blueprint) {
		table.ID()
		table.String("resource_type")
		table.BigInteger("resource_id")
		table.BigInteger("price_cents")
		table.Timestamps()

		table.Unique("resource_type", "resource_id")
	})
}

func createStatementsTable(ctx context.Context) error {
	return schema.Create(ctx, "billing_statements", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("project_id").Constrained().RestrictOnDelete()
		table.Date("month")
		table.BigInteger("total_cents")
		table.Timestamps()

		table.Unique("project_id", "month")
	})
}

func createLinesTable(ctx context.Context) error {
	return schema.Create(ctx, "billing_lines", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("statement_id").References("billing_statements").CascadeOnDelete()
		table.ForeignID("allocation_id").Constrained().RestrictOnDelete()
		table.String("resource")
		table.String("cost_center")
		table.Double("quantity")
		table.String("unit")
		table.BigInteger("price_cents")
		table.BigInteger("amount_cents")
		table.Timestamps()
	})
}
