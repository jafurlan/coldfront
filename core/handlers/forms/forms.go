// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package forms validates requests that mix struct fields with fields known only at runtime.
package forms

import (
	"errors"

	"go.laravel.com/validation"
	"go.laravel.com/web"
)

// Validate runs T's own rules and dynamic, and reports the failures of both together. The error is ready for web.Fail.
func Validate[T any](r *web.Request, dynamic func(form T) (validation.Errors, error)) (T, error) {
	form, err := r.Bind[T]()
	if err != nil {
		return form, err
	}
	extra, err := dynamic(form)
	if err != nil {
		return form, err
	}

	form, err = r.Validate[T]()
	invalid, ok := errors.AsType[*web.InputError](err)
	if err != nil && !ok {
		return form, err
	}
	if !ok {
		invalid = &web.InputError{}
	}
	for field, messages := range extra.All() {
		for _, message := range messages {
			invalid.Fields.Add(field, message)
		}
	}
	if len(invalid.Fields) > 0 {
		return form, invalid
	}

	return form, nil
}
