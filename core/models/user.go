// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package models

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/mail"
	"go.laravel.com/model"
)

type User struct {
	ID   int64  `json:"id"`
	Name string `json:"name" search:"text"`
	// Username is the login name on clusters and storage systems.
	Username string `json:"username" search:"text"`
	Email    string `json:"email" search:"text"`
	IsAdmin  bool   `json:"is_admin"`
	// DeactivatedAt is set for people who may no longer log in or use what their projects have.
	DeactivatedAt   *time.Time `json:"deactivated_at"`
	EmailVerifiedAt *time.Time `json:"-"`
	Password        string     `json:"-"`
	RememberToken   *string    `json:"-"`
	CreatedAt       time.Time  `json:"-"`
	UpdatedAt       time.Time  `json:"-"`
}

func (User) MorphName() string { return "user" }

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	return u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}

func (u User) MailAddress() mail.Address {
	return mail.Addr(u.Email, u.Name)
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}

// Administer allows only administrators.
func Administer() auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.IsAdmin)
	}
}

// Users finds accounts for logging in, by email address or username. It leaves out deactivated ones, which also ends their open sessions.
type Users struct {
	auth.ModelUsers[User]
}

func (Users) Find(ctx context.Context, id string) (*User, error) {
	user, err := model.Query[User]().WhereNull("deactivated_at").Find(ctx, id)

	return auth.Found(&user, err)
}

func (Users) FindForLogin(ctx context.Context, login string) (*User, error) {
	user, err := model.Query[User]().
		WhereNull("deactivated_at").
		WhereRaw("(lower(email) = lower(?) or username = lower(?))", login, login).
		First(ctx)

	return auth.Found(&user, err)
}
