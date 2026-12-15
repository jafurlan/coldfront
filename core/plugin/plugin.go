// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package plugin is the contract between ColdFront and its plugins.
package plugin

import (
	"context"
	"io/fs"

	laravel "go.laravel.com"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
)

// Plugin is a Laravel package that also describes what it adds to ColdFront.
type Plugin interface {
	laravel.Package
	Manifest() Manifest
}

type Manifest struct {
	// Name is the plugin's namespace for assets, component names, and URLs.
	Name string

	Resources []ResourceType
	Guards    []Guard
	Nav       []NavItem
	Slots     []Slot
	// Charts go with the statistics on the dashboard.
	Charts []ChartSource
	// Subjects lists the zero values of the plugin's models that people can comment on and tag.
	Subjects []models.Subject

	// Frontend holds dist/plugin.js and dist/plugin.css. Leave it nil when the plugin has no components of its own.
	Frontend fs.FS
}

// ResourceType makes one of the plugin's models allocatable.
type ResourceType struct {
	// Model is the zero value of the model, such as StorageResource{}.
	Model models.Resource
	Label string
	// Offers lists the resources that users may request.
	Offers func(ctx context.Context) ([]Offer, error)
	// Extension may be nil when allocations of the resource carry no data of their own.
	Extension Extension
	// Meter may be nil when use can't be measured.
	Meter *Meter
}

func (t ResourceType) Name() string { return t.Model.MorphName() }

// Offer is a resource that users may request.
type Offer struct {
	ID      int64  `json:"id"`
	Name    string `json:"name"`
	Details string `json:"details"`
}

// Extension keeps plugin data for each allocation of a resource, in the plugin's own tables.
type Extension interface {
	// Fields returns what a request for this resource asks. The resource may no longer exist.
	Fields(ctx context.Context, resourceID int64) ([]fields.Field, error)
	// Create runs in the transaction that creates the allocation.
	Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error
	// Update saves the values of an approved change, in the transaction that approves it. Return an error made with Reject to refuse it. Guards don't run for changes.
	Update(ctx context.Context, allocation *models.Allocation, values fields.Values) error
	Values(ctx context.Context, allocation *models.Allocation) (fields.Values, error)
	// Provision makes the backing system match the saved values. It runs again after each approved change and when the project's members change, and may run again after a crash, so it must be safe to repeat.
	Provision(ctx context.Context, allocation *models.Allocation) error
	// Deprovision has the same requirements as Provision.
	Deprovision(ctx context.Context, allocation *models.Allocation) error
}

// Guard rejects a status change by returning an error made with Reject. It runs in the transaction that holds the allocation's row lock.
type Guard func(ctx context.Context, allocation *models.Allocation, to models.Status) error

// Reject returns an error that web.Fail shows to the user as the reason that their change was refused.
func Reject(reason string) error {
	var fields validation.Errors
	fields.Add("rejection", reason)

	return &web.InputError{Fields: fields}
}

type NavItem struct {
	Label     string
	Route     string
	AdminOnly bool
}

// none is the extension of allocations that carry no plugin data.
type none struct{}

func (none) Fields(context.Context, int64) ([]fields.Field, error) { return nil, nil }

func (none) Create(context.Context, *models.Allocation, fields.Values) error { return nil }

func (none) Update(context.Context, *models.Allocation, fields.Values) error { return nil }

func (none) Values(context.Context, *models.Allocation) (fields.Values, error) { return nil, nil }

func (none) Provision(context.Context, *models.Allocation) error { return nil }

func (none) Deprovision(context.Context, *models.Allocation) error { return nil }
