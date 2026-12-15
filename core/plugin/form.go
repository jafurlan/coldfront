// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package plugin

import (
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"coldfront.dev/core/fields"
)

// Form is a page that ColdFront renders for a plugin, so the plugin needs no JavaScript. The page sends the values to Action with PUT.
type Form struct {
	Title  string
	Action string
	Fields []fields.Field
	Values fields.Values
}

type formInput struct {
	Values map[string]any `json:"values"`
}

func (f Form) Render() *web.Response {
	return inertia.Render("Plugins/Form", inertia.Props{
		"title":  f.Title,
		"action": f.Action,
		"fields": f.Fields,
		"values": f.Values,
	})
}

// Submitted returns the validated values of a form made of fields. The error is ready for web.Fail.
func Submitted(r *web.Request, definitions []fields.Field) (fields.Values, error) {
	input, err := r.Bind[formInput]()
	if err != nil {
		return nil, err
	}
	values, invalid, err := fields.Validate(r, "values", definitions, input.Values)
	if err != nil {
		return nil, err
	}
	if len(invalid) > 0 {
		return nil, &web.InputError{Fields: invalid}
	}

	return values, nil
}
