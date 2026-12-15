// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

var migrations = []db.Migration{
	{Name: "2026_12_17_100000_create_billing_rates_table", Run: createRatesTable},
	{Name: "2026_12_17_100100_create_billing_statements_table", Run: createStatementsTable},
	{Name: "2026_12_17_100200_create_billing_lines_table", Run: createLinesTable},
	{Name: "2026_12_18_300000_turn_billing_statements_into_invoices", Run: turnStatementsIntoInvoices},
	{Name: "2026_12_18_300100_create_billing_allowances_table", Run: createAllowancesTable},
	{Name: "2026_12_18_300200_create_billing_discounts_table", Run: createDiscountsTable},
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

func turnStatementsIntoInvoices(ctx context.Context) error {
	if err := schema.Rename(ctx, "billing_statements", "billing_invoices"); err != nil {
		return err
	}
	err := schema.Alter(ctx, "billing_invoices", func(table *schema.Blueprint) {
		// Every statement had already been issued.
		table.String("status").Default("sent")
		table.Date("issued_on").Nullable()
		table.Date("due_on").Nullable()
		table.Date("paid_on").Nullable()
		table.String("payment_method").Nullable()
		table.String("payment_reference").Nullable()
		table.Text("void_reason").Nullable()
		table.DropUnique("billing_statements_project_id_month_unique")
	})
	if err != nil {
		return err
	}
	err = schema.Alter(ctx, "billing_lines", func(table *schema.Blueprint) {
		table.RenameColumn("statement_id", "invoice_id")
		table.String("kind").Default("charge")
		table.String("description").Default("")
	})
	if err != nil {
		return err
	}
	for _, statement := range []string{
		"update billing_invoices set issued_on = month + interval '1 month', due_on = month + interval '1 month 30 days'",
		// A void invoice doesn't count, so that a corrected one can replace it.
		"create unique index billing_invoices_project_id_month_unique on billing_invoices (project_id, month) where status <> 'void'",
	} {
		if _, err := db.Exec(ctx, statement); err != nil {
			return err
		}
	}

	return nil
}

func createAllowancesTable(ctx context.Context) error {
	return schema.Create(ctx, "billing_allowances", func(table *schema.Blueprint) {
		table.ID()
		table.String("resource_type")
		table.BigInteger("resource_id")
		table.ForeignID("project_id").Nullable().Constrained().CascadeOnDelete()
		table.BigInteger("quantity")
		table.Timestamps()
	})
}

func createDiscountsTable(ctx context.Context) error {
	return schema.Create(ctx, "billing_discounts", func(table *schema.Blueprint) {
		table.ID()
		table.String("reason")
		table.String("resource_type").Nullable()
		table.BigInteger("resource_id").Nullable()
		table.ForeignID("project_id").Nullable().Constrained().CascadeOnDelete()
		table.BigInteger("percent").Nullable()
		table.BigInteger("amount_cents").Nullable()
		table.Timestamps()
	})
}
