// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"context"
	"errors"
	"fmt"
	"slices"

	laravel "go.laravel.com"

	"coldfront.dev/core/models"
)

// Registry holds what the installed plugins add to ColdFront.
type Registry struct {
	manifests []Manifest
	resources []ResourceType
}

func NewRegistry(plugins ...Plugin) *Registry {
	r := &Registry{}
	for _, p := range plugins {
		manifest := p.Manifest()
		r.manifests = append(r.manifests, manifest)
		for _, resource := range manifest.Resources {
			if resource.Extension == nil {
				resource.Extension = none{}
			}
			r.resources = append(r.resources, resource)
		}
	}

	return r
}

// Err reports plugins that clash with each other.
func (r *Registry) Err() error {
	var err error
	taken := map[string]bool{}
	for _, manifest := range r.manifests {
		if taken[manifest.Name] {
			err = errors.Join(err, fmt.Errorf("two plugins are named %q", manifest.Name))
		}
		taken[manifest.Name] = true
	}
	clear(taken)
	for _, resource := range r.resources {
		if taken[resource.Name()] {
			err = errors.Join(err, fmt.Errorf("two resource types are named %q", resource.Name()))
		}
		taken[resource.Name()] = true
	}

	return err
}

func (r *Registry) Manifests() []Manifest { return r.manifests }

// From returns the registry of ctx's application.
func From(ctx context.Context) *Registry {
	return laravel.ServicesOf[*Registry](ctx)
}

// ResourceTypes returns the allocatable resource types, in the order plugins registered them.
func (r *Registry) ResourceTypes() []ResourceType { return r.resources }

// Resource reports false for a type whose plugin isn't installed.
func (r *Registry) Resource(name string) (ResourceType, bool) {
	i := slices.IndexFunc(r.resources, func(resource ResourceType) bool { return resource.Name() == name })
	if i < 0 {
		return ResourceType{}, false
	}

	return r.resources[i], true
}

// Extension returns one that does nothing when the allocation's resource type has none or isn't installed.
func (r *Registry) Extension(allocation *models.Allocation) Extension {
	if resource, ok := r.Resource(allocation.ResourceType); ok {
		return resource.Extension
	}

	return none{}
}

// Check runs every plugin's guards against a status change.
func (r *Registry) Check(ctx context.Context, allocation *models.Allocation, to models.Status) error {
	for _, manifest := range r.manifests {
		for _, guard := range manifest.Guards {
			if err := guard(ctx, allocation, to); err != nil {
				return err
			}
		}
	}

	return nil
}
