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
	var form T
	err := r.ValidateInto(&form)
	invalid, ok := errors.AsType[*web.InputError](err)
	if err != nil && !ok {
		return form, err
	}
	failed, err := dynamic(form)
	if err != nil {
		return form, err
	}
	if invalid != nil {
		failed = append(invalid.Fields, failed...)
	}
	if len(failed) > 0 {
		return form, &web.InputError{Fields: failed}
	}

	return form, nil
}
