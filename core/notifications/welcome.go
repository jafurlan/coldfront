// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package notifications

import "go.laravel.com/mail"

// Welcome invites a person to choose a password for the account that an administrator made. It is not a notification, because its link comes from auth.SendResetLinkWith.
type Welcome struct {
	Name     string
	Username string
	URL      string
}

func (w Welcome) Build() mail.Message {
	return mail.Message{Subject: "Choose a password for your account", View: "coldfront::welcome", Data: w}
}
