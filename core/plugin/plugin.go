// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package plugin is the contract between ColdFront and its plugins.
package plugin

import (
	"context"

	laravel "go.laravel.com"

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
	Name  string
	Label string

	Resources []ResourceType
	Guards    []Guard
	Nav       []NavItem
	Slots     []Slot

	// Script and Stylesheet are paths in the files that the plugin registers with Registrar.Assets under Name.
	Script     string
	Stylesheet string
}

// ResourceType makes one of the plugin's models allocatable.
type ResourceType struct {
	// Model is the zero value of the model, such as StorageResource{}.
	Model   any
	Label   string
	Options func(ctx context.Context) ([]fields.Option, error)
	// Extension may be nil when allocations of the resource carry no data of their own.
	Extension Extension
}

// Extension keeps plugin data for each allocation of a resource, in the plugin's own tables.
type Extension interface {
	Fields(ctx context.Context) ([]fields.Field, error)
	// Create runs in the transaction that creates the allocation.
	Create(ctx context.Context, allocation *models.Allocation, values fields.Values) error
	// Update saves the values of an approved change, in the transaction that approves it. Return an error made with Reject to refuse it. Guards don't run for changes.
	Update(ctx context.Context, allocation *models.Allocation, values fields.Values) error
	Values(ctx context.Context, allocation *models.Allocation) (fields.Values, error)
	// Provision makes the backing system match the saved values. It runs again after each approved change, and may run again after a crash, so it must be safe to repeat.
	Provision(ctx context.Context, allocation *models.Allocation) error
	// Deprovision has the same requirements as Provision.
	Deprovision(ctx context.Context, allocation *models.Allocation) error
}

// Guard rejects a status change by returning an error made with Reject. It runs in the transaction that holds the allocation's row lock.
type Guard func(ctx context.Context, allocation *models.Allocation, to models.Status) error

// Rejection is a Guard's reason, which the user sees.
type Rejection struct{ Reason string }

func (r Rejection) Error() string { return r.Reason }

func Reject(reason string) error { return Rejection{Reason: reason} }

type NavItem struct {
	Label     string `json:"label"`
	Route     string `json:"-"`
	AdminOnly bool   `json:"-"`
}
