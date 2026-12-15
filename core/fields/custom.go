// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package fields

import (
	"context"

	"go.laravel.com/model"

	"coldfront.dev/core/models"
)

// Custom returns the fields that administrators added to subject, such as "allocation".
func Custom(ctx context.Context, subject string) ([]Field, error) {
	records, err := model.Query[models.CustomField]().WhereEq("subject", subject).OrderBy("id").Get(ctx)
	if err != nil {
		return nil, err
	}

	fields := make([]Field, 0, len(records))
	for _, record := range records {
		field := Field{Name: record.Name, Label: record.Label, Type: Type(record.Type), Required: record.Required}
		for _, option := range record.Options.V {
			field.Options = append(field.Options, Option{Value: option, Label: option})
		}
		fields = append(fields, field)
	}

	return fields, nil
}
