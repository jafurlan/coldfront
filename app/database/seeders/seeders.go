// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package seeders

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/model"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"
	"coldfront.dev/plugins/storage"
)

var All = []laravel.Seeder{
	{Name: "database", Run: database, WithoutEvents: true},
}

// The demo accounts all have the password "password".
func database(ctx context.Context) error {
	if _, err := factories.User.Create(ctx, factories.Admin, named("Ada Admin", "admin@example.com")); err != nil {
		return err
	}
	owner, err := factories.User.Create(ctx, named("Pat Investigator", "pi@example.com"))
	if err != nil {
		return err
	}
	if _, err := factories.User.Create(ctx, named("Robin Outsider", "outsider@example.com")); err != nil {
		return err
	}
	if _, err := factories.Project(&owner).Create(ctx, func(project *models.Project) {
		project.Name = "Protein folding at scale"
	}); err != nil {
		return err
	}

	for _, resource := range []storage.Resource{
		{Name: "Research storage", RootPath: "/projects", CapacityBytes: 100 << 40},
		{Name: "Scratch", RootPath: "/scratch", CapacityBytes: 5 << 40},
	} {
		if err := model.Create(ctx, &resource); err != nil {
			return err
		}
	}

	return laravel.CallSeeder(ctx, "slurm")
}

func named(name, email string) func(*models.User) {
	return func(user *models.User) {
		user.Name, user.Email = name, email
	}
}
