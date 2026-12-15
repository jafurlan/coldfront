// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"slices"

	"go.laravel.com/console"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/mail"
	"go.laravel.com/model"
	"go.laravel.com/notification"
	"go.laravel.com/number"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// daysToPay is how long after it is sent an invoice is due.
const daysToPay = 30

var ErrMonthNotOver = errors.New("the month isn't over yet")

// DraftAll creates draft invoices for the month that day is in and returns how many it created. Projects without charges, or with an invoice for the month that isn't void, are skipped.
func DraftAll(ctx context.Context, day date.Date) (int, error) {
	month := plugin.FirstOfMonth(day)
	if !month.AddMonths(1).AddDays(-1).Before(date.Today(ctx)) {
		return 0, ErrMonthNotOver
	}
	ids, err := model.Query[models.Project]().OrderBy("id").Pluck[int64](ctx, "id")
	if err != nil {
		return 0, err
	}
	charges, err := chargesFor(ctx, month, ids...)
	if err != nil {
		return 0, err
	}
	created := 0
	for _, id := range ids {
		if len(charges[id]) == 0 {
			continue
		}
		err := db.Transaction(ctx, func(ctx context.Context) error {
			// The lock makes two runs at the same time wait for each other.
			if _, err := model.Query[models.Project]().WhereEq("id", id).LockForUpdate().First(ctx); err != nil {
				return err
			}
			exists, err := model.Query[Invoice]().WhereEq("project_id", id).WhereEq("month", month).Where("status", "!=", Void).Exists(ctx)
			if err != nil || exists {
				return err
			}
			invoice := Invoice{ProjectID: id, Month: month, Status: Draft, TotalCents: total(charges[id])}
			if err := model.Create(ctx, &invoice); err != nil {
				return err
			}
			created++

			return model.CreateManyRelated(ctx, &invoice, "lines", charges[id])
		})
		if err != nil {
			return created, fmt.Errorf("billing project %d: %w", id, err)
		}
	}

	return created, nil
}

// change locks an invoice and runs do, or refuses when the invoice's status isn't one of from.
func change(ctx context.Context, id int64, from []Status, do func(ctx context.Context, invoice *Invoice) error) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		invoice, err := model.Query[Invoice]().WhereEq("id", id).LockForUpdate().First(ctx)
		if err != nil {
			return err
		}
		if !slices.Contains(from, invoice.Status) {
			return plugin.Reject(fmt.Sprintf("This can't be done to an invoice that is %s.", invoice.Status))
		}

		return do(ctx, &invoice)
	})
}

// Recalculate makes a draft's lines again, with the current rates, allowances, and discounts.
func Recalculate(ctx context.Context, id int64) error {
	return change(ctx, id, []Status{Draft}, func(ctx context.Context, invoice *Invoice) error {
		charges, err := chargesFor(ctx, invoice.Month, invoice.ProjectID)
		if err != nil {
			return err
		}
		lines := charges[invoice.ProjectID]
		if _, err := model.Query[Line]().WhereEq("invoice_id", id).Delete(ctx); err != nil {
			return err
		}
		if err := model.CreateManyRelated(ctx, invoice, "lines", lines); err != nil {
			return err
		}

		return model.Update(ctx, invoice, db.Values{"total_cents": total(lines)})
	})
}

// Send emails a draft to the project's owner. An invoice for nothing is paid at once.
func Send(ctx context.Context, id int64) error {
	return change(ctx, id, []Status{Draft}, func(ctx context.Context, invoice *Invoice) error {
		today := date.Today(ctx)
		values := db.Values{"status": Sent, "issued_on": today, "due_on": today.AddDays(daysToPay)}
		if invoice.TotalCents == 0 {
			values["status"], values["paid_on"] = Paid, today
		}
		if err := model.Update(ctx, invoice, values); err != nil {
			return err
		}
		project, err := model.Query[models.Project]().WhereEq("id", invoice.ProjectID).With("owner").First(ctx)
		if err != nil {
			return err
		}

		return notification.Queue(ctx, InvoiceSent{
			InvoiceID: invoice.ID, Number: invoice.Number(), Project: project.Name, Month: invoice.Month.Format(monthLayout),
			Total: number.Cents(invoice.TotalCents, currency), DueOn: today.AddDays(daysToPay).Format("January 2, 2006"),
		}, project.Owner)
	})
}

type Payment struct {
	PaidOn    date.Date
	Method    string
	Reference *string
}

// Pay records that an invoice was paid in full.
func Pay(ctx context.Context, id int64, payment Payment) error {
	return change(ctx, id, []Status{Sent}, func(ctx context.Context, invoice *Invoice) error {
		return model.Update(ctx, invoice, db.Values{
			"status": Paid, "paid_on": payment.PaidOn, "payment_method": payment.Method, "payment_reference": payment.Reference,
		})
	})
}

// Cancel voids an invoice, so DraftAll can make another for the same month.
func Cancel(ctx context.Context, id int64, reason string) error {
	return change(ctx, id, []Status{Draft, Sent}, func(ctx context.Context, invoice *Invoice) error {
		return model.Update(ctx, invoice, db.Values{"status": Void, "void_reason": reason})
	})
}

type InvoiceSent struct {
	InvoiceID int64
	Number    string
	Project   string
	Month     string
	Total     string
	DueOn     string
}

func (n InvoiceSent) Messages(*models.User) (notification.Messages, error) {
	return notification.Messages{Mail: mail.Message{
		Subject: fmt.Sprintf("Invoice %s for %s", n.Number, n.Project),
		View:    "billing::invoice-sent",
		Data:    n,
	}}, nil
}

type draftInvoices struct {
	month string
}

func (*draftInvoices) Name() string        { return "billing:draft" }
func (*draftInvoices) Description() string { return "Draft the invoices for a month, for review" }

func (d *draftInvoices) Flags(flags *flag.FlagSet) {
	flags.StringVar(&d.month, "month", "", "The `month` to bill, such as 2026-11, instead of last month")
}

func (d *draftInvoices) Run(ctx context.Context, c *console.Console) error {
	day := plugin.FirstOfMonth(date.Today(ctx)).AddDays(-1)
	if d.month != "" {
		parsed, err := date.Parse(d.month + "-01")
		if err != nil {
			return fmt.Errorf("%q is not a month, such as 2026-11", d.month)
		}
		day = parsed
	}
	created, err := DraftAll(ctx, day)
	if err != nil {
		return err
	}
	c.Successf("Drafted %d invoices for %s.", created, day.Format(monthLayout))

	return nil
}
