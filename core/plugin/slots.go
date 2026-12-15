// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"context"
	"fmt"

	laravel "go.laravel.com"

	"coldfront.dev/core/models"
)

type Position string

const (
	Alerts Position = "alerts"
	Main   Position = "main"
	Aside  Position = "aside"
)

// Component is a React component and its props. Name is a host component, such as "ui/Notice", or one from the plugin's script, such as "plugins/storage/UsageCard".
type Component struct {
	Name  string         `json:"component"`
	Props map[string]any `json:"props"`
}

// Slot adds components to a core page. Create one with OnDashboard, OnProject, or OnAllocation.
type Slot struct {
	position Position
	render   func(ctx context.Context, subject any) (*Component, error)
}

// OnDashboard renders into the user's dashboard. A nil component adds nothing.
func OnDashboard(position Position, render func(context.Context, *models.User) (*Component, error)) Slot {
	return on(position, render)
}

// OnProject renders into project pages. A nil component adds nothing.
func OnProject(position Position, render func(context.Context, *models.Project) (*Component, error)) Slot {
	return on(position, render)
}

// OnAllocation renders into allocation pages. A nil component adds nothing.
func OnAllocation(position Position, render func(context.Context, *models.Allocation) (*Component, error)) Slot {
	return on(position, render)
}

func on[T any](position Position, render func(context.Context, *T) (*Component, error)) Slot {
	return Slot{position: position, render: func(ctx context.Context, subject any) (*Component, error) {
		typed, ok := subject.(*T)
		if !ok {
			return nil, nil
		}

		return render(ctx, typed)
	}}
}

// Render returns the components that plugins add to subject's page. A slot that fails is reported and left out, so one plugin can't break a core page.
func (r *Registry) Render(ctx context.Context, subject any) map[Position][]Component {
	slots := map[Position][]Component{}
	for _, manifest := range r.manifests {
		for _, slot := range manifest.Slots {
			component, err := safely(func() (*Component, error) { return slot.render(ctx, subject) })
			if err != nil {
				laravel.Report(ctx, fmt.Errorf("plugin %s: rendering slot %s: %w", manifest.Name, slot.position, err))
				continue
			}
			if component != nil {
				slots[slot.position] = append(slots[slot.position], *component)
			}
		}
	}

	return slots
}

// safely turns a panic into an error.
func safely[T any](do func() (*T, error)) (result *T, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			result, err = nil, fmt.Errorf("panic: %v", recovered)
		}
	}()

	return do()
}
