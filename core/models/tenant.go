// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"time"

	"go.laravel.com/model"
)

// Tenant is a part of the organization, such as a college or a department. Tenants form a tree.
type Tenant struct {
	ID        int64     `json:"id"`
	ParentID  *int64    `json:"parent_id"`
	Name      string    `json:"name"`
	CreatedAt time.Time `json:"-"`
	UpdatedAt time.Time `json:"-"`

	Managers []User    `json:"managers,omitzero" model:"belongs_to_many,table=tenant_managers"`
	Projects []Project `json:"-" model:"has_many"`

	ProjectsCount *int `json:"projects_count,omitzero" model:"count"`
}

func (Tenant) MorphName() string { return "tenant" }

// ResourceTenant reserves a resource for the projects of a tenant and the tenants below it. Core keeps it, because the resource itself is in a plugin's table.
type ResourceTenant struct {
	ID           int64
	ResourceType string
	ResourceID   int64
	TenantID     int64
	CreatedAt    time.Time
	UpdatedAt    time.Time

	Resource Resource `model:"morph_to"`
}

func (ResourceTenant) MorphName() string { return "resource_tenant" }

// below selects the tenants in start and everything under them.
func below(start string) string {
	return "projects.tenant_id in (with recursive tree as (" + start +
		" union select tenants.id from tenants join tree on tenants.parent_id = tree.id) select id from tree)"
}

var managed = below("select tenant_id as id from tenant_managers where user_id = ?")

// ProjectsOfTenant keeps the projects of a tenant and of the tenants below it.
func ProjectsOfTenant(id int64) func(*model.Builder[Project]) *model.Builder[Project] {
	return func(q *model.Builder[Project]) *model.Builder[Project] {
		return q.WhereRaw(below("select id from tenants where id = ?"), id)
	}
}
