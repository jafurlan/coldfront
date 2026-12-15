// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package billing

import (
	"context"
	"fmt"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/model"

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

// Allowance is use of a resource that costs nothing, every month. A project's allowances for one resource add up.
type Allowance struct {
	ID           int64
	ResourceType string
	ResourceID   int64
	// ProjectID is nil when every project gets it.
	ProjectID *int64
	// Quantity is in the meter's unit.
	Quantity  int64
	CreatedAt time.Time
	UpdatedAt time.Time

	Project *models.Project `model:"belongs_to"`
}

func (Allowance) TableName() string { return "billing_allowances" }

func (Allowance) MorphName() string { return "billing.allowance" }

// Discount lowers what is left after allowances. Only the most specific discount applies to a charge.
type Discount struct {
	ID     int64
	Reason string
	// ResourceType and ResourceID are nil when the discount is for every resource, and ProjectID is nil when it is for every project.
	ResourceType *string
	ResourceID   *int64
	ProjectID    *int64
	// Exactly one of Percent and AmountCents is set. An amount is taken off once on each invoice.
	Percent     *int64
	AmountCents *int64
	CreatedAt   time.Time
	UpdatedAt   time.Time

	Project *models.Project `model:"belongs_to"`
}

func (Discount) TableName() string { return "billing_discounts" }

func (Discount) MorphName() string { return "billing.discount" }

type Status string

const (
	Draft Status = "draft"
	Sent  Status = "sent"
	Paid  Status = "paid"
	Void  Status = "void"
)

// Invoice is what a project owes for one month. Its lines change only while it is a draft.
type Invoice struct {
	ID        int64
	ProjectID int64
	// Month is the first day of the month.
	Month      date.Date
	Status     Status
	TotalCents int64
	// IssuedOn is nil until the invoice is sent. Only administrators see it before that.
	IssuedOn         *date.Date
	DueOn            *date.Date
	PaidOn           *date.Date
	PaymentMethod    *string
	PaymentReference *string
	VoidReason       *string
	CreatedAt        time.Time
	UpdatedAt        time.Time

	Project *models.Project `model:"belongs_to"`
	Lines   []Line          `model:"has_many"`
	Tags    []models.Tag    `model:"morph_to_many,name=taggable"`
}

func (Invoice) TableName() string { return "billing_invoices" }

func (Invoice) MorphName() string { return "billing.invoice" }

func (i Invoice) Number() string { return fmt.Sprintf("INV-%05d", i.ID) }

func (i Invoice) overdue(today date.Date) bool {
	return i.Status == Sent && i.DueOn != nil && i.DueOn.Before(today)
}

func (i Invoice) AuthorizeView(ctx context.Context, user *models.User) error {
	if user.IsAdmin {
		return nil
	}
	project, err := model.Find[models.Project](ctx, i.ProjectID)
	if err != nil {
		return err
	}
	if i.IssuedOn == nil || project.OwnerID != user.ID {
		return auth.DenyAsNotFound()
	}

	return nil
}

func (Invoice) AuthorizeTag(ctx context.Context, user *models.User) error {
	return models.Administer()(ctx, user)
}

func (i Invoice) SyncTags(ctx context.Context, ids []int64) (model.Changes[int64], error) {
	return model.Sync(ctx, &i, "tags", ids)
}

// invoicesVisibleTo matches AuthorizeView.
func invoicesVisibleTo(user *models.User) func(*model.Builder[Invoice]) *model.Builder[Invoice] {
	return func(q *model.Builder[Invoice]) *model.Builder[Invoice] {
		if user.IsAdmin {
			return q
		}

		return q.WhereNotNull("issued_on").WhereRelationEq("project", "owner_id", user.ID)
	}
}

type LineKind string

const (
	ChargeLine    LineKind = "charge"
	AllowanceLine LineKind = "allowance"
	DiscountLine  LineKind = "discount"
)

// Line copies the name, price, and cost center, so later edits don't change sent invoices. Allowances and discounts are lines with a negative amount, under the cost center of the charge that they lower.
type Line struct {
	ID           int64
	InvoiceID    int64
	AllocationID int64
	Kind         LineKind
	Resource     string
	// Description is the reason for a discount, and is empty on the other kinds.
	Description string
	CostCenter  string
	// Quantity is in the meter's unit, and zero for a discount.
	Quantity    float64
	Unit        plugin.Unit
	PriceCents  int64
	AmountCents int64
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

func (Line) TableName() string { return "billing_lines" }
