// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package tenants answers questions about the tree of tenants.
package tenants

import (
	"context"
	"fmt"
	"slices"

	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
)

type Node struct {
	models.Tenant
	// Path names the tenant and everything above it, such as "Arts and Sciences / Biology".
	Path  string `json:"path"`
	Depth int    `json:"depth"`
}

// Tree lists the tenants, each followed by the ones below it.
type Tree []Node

func Load(ctx context.Context, relations ...string) (Tree, error) {
	tenants, err := model.Query[models.Tenant]().With(relations...).WithCount("projects").OrderBy("name").OrderBy("id").Get(ctx)
	if err != nil {
		return nil, err
	}
	children := map[int64][]models.Tenant{}
	for _, tenant := range tenants {
		parent := int64(0)
		if tenant.ParentID != nil {
			parent = *tenant.ParentID
		}
		children[parent] = append(children[parent], tenant)
	}
	tree := Tree{}
	var add func(parent int64, prefix string, depth int)
	add = func(parent int64, prefix string, depth int) {
		for _, tenant := range children[parent] {
			tree = append(tree, Node{tenant, prefix + tenant.Name, depth})
			add(tenant.ID, prefix+tenant.Name+" / ", depth+1)
		}
	}
	add(0, "", 0)

	return tree, nil
}

func (t Tree) find(id *int64) *Node {
	if id == nil {
		return nil
	}
	if i := slices.IndexFunc(t, func(node Node) bool { return node.ID == *id }); i >= 0 {
		return &t[i]
	}

	return nil
}

// Path returns an empty string for nil.
func (t Tree) Path(id *int64) string {
	if node := t.find(id); node != nil {
		return node.Path
	}

	return ""
}

// Within reports whether id is ancestor or a tenant below it.
func (t Tree) Within(id *int64, ancestor int64) bool {
	for node := t.find(id); node != nil; node = t.find(node.ParentID) {
		if node.ID == ancestor {
			return true
		}
	}

	return false
}

type Resource struct {
	Type string
	ID   int64
}

// Reserved maps each reserved resource to the tenant it is for. Anyone may request the others.
func Reserved(ctx context.Context) (map[Resource]int64, error) {
	rows, err := model.Query[models.ResourceTenant]().Get(ctx)
	if err != nil {
		return nil, err
	}
	reserved := map[Resource]int64{}
	for _, row := range rows {
		reserved[Resource{row.ResourceType, row.ResourceID}] = row.TenantID
	}

	return reserved, nil
}

// CheckRequest returns an error for web.Fail when the resource is reserved for a tenant that the project isn't part of.
func CheckRequest(ctx context.Context, projectID int64, resource Resource) error {
	reserved, err := Reserved(ctx)
	if err != nil {
		return err
	}
	owner, ok := reserved[resource]
	if !ok {
		return nil
	}
	project, err := model.Find[models.Project](ctx, projectID)
	if err != nil {
		return err
	}
	tree, err := Load(ctx)
	if err != nil || tree.Within(project.TenantID, owner) {
		return err
	}
	var invalid validation.Errors
	invalid.Add("resource_id", fmt.Sprintf("That resource is reserved for projects in %s.", tree.Path(&owner)))

	return &web.InputError{Fields: invalid}
}
