// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package factories

import (
	"go.laravel.com/db"
	"go.laravel.com/factory"

	"coldfront.dev/core/models"
)

var User = factory.New(func(fake *factory.Faker) models.User {
	return models.User{
		Name:            fake.Name(),
		Username:        fake.Unique().UserName(),
		Email:           fake.Unique().Email(),
		EmailVerifiedAt: new(fake.Now()),
		Password:        fake.Password(),
	}
})

func Admin(user *models.User) {
	user.IsAdmin = true
}

func Project(owner *models.User) *factory.Factory[models.Project] {
	return factory.New(func(fake *factory.Faker) models.Project {
		return models.Project{
			OwnerID:      owner.ID,
			Name:         fake.Company(),
			CustomFields: db.NewJSON(map[string]any{}),
		}
	})
}
