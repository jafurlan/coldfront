// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package seeders

import laravel "go.laravel.com"

var All = []laravel.Seeder{
	{Name: "demo", Run: demo},
}
