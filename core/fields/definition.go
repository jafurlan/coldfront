// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package fields

import (
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
)

// Definition is what an administrator enters to define a field. Embed it in a form and add Constraints to the form's own.
type Definition struct {
	Name     string   `json:"name"`
	Label    string   `json:"label"`
	Type     Type     `json:"type"`
	Required bool     `json:"required"`
	Options  []string `json:"options"`
}

// Constraints takes the rule that keeps the name from being used twice.
func (d *Definition) Constraints(unique validation.Rule) []validation.FieldRules {
	return []validation.FieldRules{
		// The name becomes part of a JSON path in queries, so it must not hold -> or brackets.
		rule.Field(&d.Name, rule.Required, rule.Max(50), rule.Regex(`^[a-z][a-z0-9_]*$`), unique),
		rule.Field(&d.Label, rule.Required, rule.Max(50)),
		rule.Field(&d.Type, rule.Required, rule.In(Text, Integer, Boolean, Date, Select)),
		rule.Field(&d.Options, rule.When(d.Type == Select, rule.Required), rule.Each(rule.Required, rule.Max(100), rule.Distinct)),
	}
}

func (d *Definition) Field() Field {
	field := Field{Name: d.Name, Label: d.Label, Type: d.Type, Required: d.Required}
	if d.Type == Select {
		for _, option := range d.Options {
			field.Options = append(field.Options, Option{Value: option, Label: option})
		}
	}

	return field
}
