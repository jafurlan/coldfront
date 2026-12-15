// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"strings"
	"testing"

	"coldfront.dev/core/factories"

	"app/tests"
)

func TestLoggingIn(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.PostJSON("/login", map[string]string{"login": user.Email, "password": "wrong"}).AssertInvalid("login").AssertGuest()
	client.PostJSON("/login", map[string]string{"login": user.Email, "password": "password"}).AssertAuthenticatedAs(&user)
	client.Post("/logout", nil).AssertGuest()
	client.PostJSON("/login", map[string]string{"login": strings.ToUpper(user.Username), "password": "password"}).AssertAuthenticatedAs(&user)
	client.Get("/").AssertOK().AssertInertia("Dashboard")
	client.Post("/logout", nil).AssertRedirect("/login").AssertGuest()
}
