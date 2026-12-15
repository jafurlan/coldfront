// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"testing"

	"coldfront.dev/core/factories"

	"app/tests"
)

func TestLoggingIn(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.PostJSON("/login", map[string]string{"email": user.Email, "password": "wrong"}).AssertInvalid("email").AssertGuest()
	client.PostJSON("/login", map[string]string{"email": user.Email, "password": "password"}).AssertAuthenticatedAs(&user)
	client.Get("/").AssertOK().AssertInertia("Dashboard")
	client.Post("/logout", nil).AssertRedirect("/login").AssertGuest()
}
