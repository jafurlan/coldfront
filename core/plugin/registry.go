// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"context"
	"errors"
	"fmt"

	laravel "go.laravel.com"

	"coldfront.dev/core/models"
)

// Registry holds what the installed plugins add to ColdFront.
type Registry struct {
	manifests []Manifest
	resources map[string]ResourceType
	order     []string
	err       error
}

func NewRegistry(plugins ...Plugin) *Registry {
	r := &Registry{resources: map[string]ResourceType{}}
	names := map[string]bool{}
	for _, p := range plugins {
		manifest := p.Manifest()
		if names[manifest.Name] {
			r.fail("two plugins are named %q", manifest.Name)
		}
		names[manifest.Name] = true
		r.manifests = append(r.manifests, manifest)

		for _, resource := range manifest.Resources {
			named, ok := resource.Model.(interface{ MorphName() string })
			if !ok {
				r.fail("plugin %s: %T needs a MorphName method with a value receiver", manifest.Name, resource.Model)
				continue
			}
			name := named.MorphName()
			if _, taken := r.resources[name]; taken {
				r.fail("plugin %s: the resource type %q is already registered", manifest.Name, name)
				continue
			}
			r.resources[name] = resource
			r.order = append(r.order, name)
		}
	}

	return r
}

func (r *Registry) fail(format string, args ...any) {
	r.err = errors.Join(r.err, fmt.Errorf(format, args...))
}

// Err reports mistakes in the installed plugins' manifests.
func (r *Registry) Err() error { return r.err }

func (r *Registry) Manifests() []Manifest { return r.manifests }

// From returns the registry of ctx's application.
func From(ctx context.Context) *Registry {
	return laravel.ServicesOf[*Registry](ctx)
}

func (r *Registry) Morphs() []any {
	morphs := make([]any, 0, len(r.order))
	for _, name := range r.order {
		morphs = append(morphs, r.resources[name].Model)
	}

	return morphs
}

// ResourceTypes returns the names of the allocatable resource types, in the order plugins registered them.
func (r *Registry) ResourceTypes() []string { return r.order }

// Resource reports false for a type whose plugin isn't installed.
func (r *Registry) Resource(name string) (ResourceType, bool) {
	resource, ok := r.resources[name]

	return resource, ok
}

// Extension returns nil when the allocation's resource type has no extension or isn't installed.
func (r *Registry) Extension(allocation *models.Allocation) Extension {
	return r.resources[allocation.ResourceType].Extension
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
