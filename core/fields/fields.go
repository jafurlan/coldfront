// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

// Package fields describes form fields that are only known at runtime.
package fields

import (
	"context"
	"encoding/json/jsontext"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/number"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"

	"coldfront.dev/core/models"
)

type Type string

const (
	Text    Type = "text"
	Integer Type = "integer"
	Boolean Type = "boolean"
	Date    Type = "date"
	Select  Type = "select"
	// Bytes takes sizes such as "10 TB" and stores a number of bytes.
	Bytes Type = "bytes"
	// Money takes amounts such as "12.50" and stores a number of cents.
	Money Type = "money"
)

type Option struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

type Field struct {
	Name     string   `json:"name"`
	Label    string   `json:"label"`
	Help     string   `json:"help,omitzero"`
	Type     Type     `json:"type"`
	Required bool     `json:"required"`
	Options  []Option `json:"options,omitzero"`
	// Min applies to integer and bytes fields.
	Min *int64 `json:"min,omitzero"`
}

// Values holds validated values by field name: string, int64, or bool, or nil when left empty.
type Values map[string]any

// Validate checks input against fields. Keys of input that name no field are dropped, and errors are named prefix.field.
func Validate(ctx context.Context, prefix string, fields []Field, input map[string]any) (Values, validation.Errors, error) {
	values := Values{}
	var invalid validation.Errors
	for _, field := range fields {
		value, messages, err := field.validate(ctx, input[field.Name])
		if err != nil {
			return nil, nil, fmt.Errorf("validating %s.%s: %w", prefix, field.Name, err)
		}
		for _, message := range messages {
			invalid.Add(prefix+"."+field.Name, message)
		}
		values[field.Name] = value
	}

	return values, invalid, nil
}

func (f Field) validate(ctx context.Context, raw any) (any, []string, error) {
	text := strings.TrimSpace(asText(raw))
	if text == "" && f.Type != Boolean {
		if f.Required {
			return check(ctx, f.Label, text, rule.Required)
		}

		return nil, nil, nil
	}

	switch f.Type {
	case Integer:
		whole, err := strconv.ParseInt(text, 10, 64)
		if err != nil {
			return nil, []string{fmt.Sprintf("The %s field must be a whole number.", strings.ToLower(f.Label))}, nil
		}

		return check(ctx, f.Label, whole, f.minimum()...)
	case Bytes:
		size, err := ParseBytes(text)
		if err != nil {
			return nil, []string{fmt.Sprintf("The %s field must be a size, such as 10 TB.", strings.ToLower(f.Label))}, nil
		}

		return check(ctx, f.Label, size, f.minimum()...)
	case Money:
		match := money.FindStringSubmatch(text)
		if match == nil {
			return nil, []string{fmt.Sprintf("The %s field must be an amount, such as 12.50.", strings.ToLower(f.Label))}, nil
		}
		cents, err := strconv.ParseInt(match[1]+(match[2] + "00")[:2], 10, 64)
		if err != nil {
			return nil, nil, err
		}

		return check(ctx, f.Label, cents, f.minimum()...)
	case Boolean:
		checked := raw == true || text == "true" || text == "1" || text == "on"

		return checked, nil, nil
	case Date:
		return check(ctx, f.Label, text, rule.DateFormat(time.DateOnly))
	case Select:
		allowed := make([]string, len(f.Options))
		for i, option := range f.Options {
			allowed[i] = option.Value
		}

		return check(ctx, f.Label, text, rule.In(allowed...))
	default:
		return check(ctx, f.Label, text, rule.Max(255))
	}
}

func (f Field) minimum() []validation.Rule {
	if f.Min == nil {
		return nil
	}

	return []validation.Rule{rule.Min(*f.Min)}
}

// check runs framework rules on one value through a struct, because validation.Validate only reads struct fields.
func check[T any](ctx context.Context, label string, value T, rules ...validation.Rule) (any, []string, error) {
	input := struct {
		Value T `json:"value"`
	}{value}
	failed, err := validation.Validate(ctx, &input, rule.Field(&input.Value, rules...).Label(strings.ToLower(label)))
	if err != nil {
		return nil, nil, err
	}

	return value, failed.Messages("value"), nil
}

func asText(raw any) string {
	switch value := raw.(type) {
	case nil:
		return ""
	case string:
		return value
	case float64:
		return strconv.FormatFloat(value, 'f', -1, 64)
	case jsontext.Value:
		return value.String()
	default:
		return fmt.Sprint(value)
	}
}

// The limit on digits keeps the number of cents within an int64.
var money = regexp.MustCompile(`^\$?([0-9]{1,12})(?:\.([0-9]{1,2}))?$`)

var size = regexp.MustCompile(`(?i)^([0-9]+(?:\.[0-9]+)?)\s*([KMGTP]?)I?B?$`)

// ParseBytes reads a size in powers of 1024, so "1 TB" and "1 TiB" are equal.
func ParseBytes(text string) (int64, error) {
	match := size.FindStringSubmatch(strings.TrimSpace(text))
	if match == nil {
		return 0, fmt.Errorf("%q is not a size", text)
	}
	amount, err := strconv.ParseFloat(match[1], 64)
	if err != nil {
		return 0, err
	}
	exponent := strings.Index("BKMGTP", strings.ToUpper(match[2]))
	bytes := amount * math.Pow(1024, float64(exponent))
	if bytes >= math.MaxInt64 {
		return 0, fmt.Errorf("%q is too large", text)
	}

	return int64(bytes), nil
}

// Size is the rule for a size that ParseBytes reads.
var Size = rule.Func(func(_ context.Context, field validation.Field) error {
	if size, err := ParseBytes(field.String()); err != nil || size == 0 {
		return field.Fail("The :attribute must be a size, such as 10 TB.")
	}

	return nil
})

// Input returns values as the text that a form shows for editing.
func Input(fields []Field, values Values) map[string]any {
	input := map[string]any{}
	for _, field := range fields {
		value := values[field.Name]
		if size, ok := value.(int64); ok && field.Type == Bytes {
			value = ExactBytes(size)
		}
		if cents, ok := value.(int64); ok && field.Type == Money {
			value = fmt.Sprintf("%d.%02d", cents/100, cents%100)
		}
		input[field.Name] = value
	}

	return input
}

// ExactBytes uses the largest unit that divides bytes evenly, because number.FileSize rounds, and saving a form would change the value.
func ExactBytes(bytes int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	unit := 0
	for bytes != 0 && bytes%1024 == 0 && unit < len(units)-1 {
		bytes /= 1024
		unit++
	}

	return strconv.FormatInt(bytes, 10) + " " + units[unit]
}

// Entry is a field's value formatted for reading.
type Entry struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

func Display(fields []Field, values Values) []Entry {
	entries := make([]Entry, 0, len(fields))
	for _, field := range fields {
		entries = append(entries, Entry{Label: field.Label, Value: field.format(values[field.Name])})
	}

	return entries
}

// Diff lists the fields whose values differ, formatted for reading.
func Diff(fields []Field, before, after Values) []models.Difference {
	var changes []models.Difference
	for _, field := range fields {
		from, to := before[field.Name], after[field.Name]
		if from == to {
			continue
		}
		if field.Type == Bytes {
			// The rounded sizes could look equal.
			from, to = Input(fields, before)[field.Name], Input(fields, after)[field.Name]
			field.Type = Text
		}
		changes = append(changes, models.Difference{Label: field.Label, From: field.format(from), To: field.format(to)})
	}

	return changes
}

func (f Field) format(value any) string {
	text := asText(value)
	switch {
	case text == "":
		return ""
	case f.Type == Boolean && text == "true":
		return "Yes"
	case f.Type == Boolean:
		return "No"
	case f.Type == Bytes:
		bytes, err := strconv.ParseInt(text, 10, 64)
		if err != nil {
			return text
		}

		return number.FileSize(bytes)
	case f.Type == Money:
		cents, err := strconv.ParseInt(text, 10, 64)
		if err != nil {
			return text
		}

		return number.Cents(cents, "USD")
	case f.Type == Date:
		if day, err := date.Parse(text); err == nil {
			return day.Format("Jan 2, 2006")
		}
	case f.Type == Select:
		for _, option := range f.Options {
			if option.Value == text {
				return option.Label
			}
		}
	}

	return text
}
