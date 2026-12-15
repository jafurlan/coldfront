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

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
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
)

type Option struct {
	Value string `json:"value"`
	Label string `json:"label"`
	// Details is a short description that the resource list shows.
	Details string `json:"details,omitzero"`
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
		number, err := strconv.ParseInt(text, 10, 64)
		if err != nil {
			return nil, []string{fmt.Sprintf("The %s field must be a whole number.", strings.ToLower(f.Label))}, nil
		}

		return check(ctx, f.Label, number, f.minimum()...)
	case Bytes:
		size, err := ParseBytes(text)
		if err != nil {
			return nil, []string{fmt.Sprintf("The %s field must be a size, such as 10 TB.", strings.ToLower(f.Label))}, nil
		}

		return check(ctx, f.Label, size, f.minimum()...)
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

var size = regexp.MustCompile(`(?i)^([0-9]+(?:\.[0-9]+)?)\s*([KMGTP]?)I?B?$`)

// ParseBytes reads a size in powers of 1024, so "1 TB" and "1 TiB" are equal.
func ParseBytes(text string) (int64, error) {
	match := size.FindStringSubmatch(strings.TrimSpace(text))
	if match == nil {
		return 0, fmt.Errorf("%q is not a size", text)
	}
	number, err := strconv.ParseFloat(match[1], 64)
	if err != nil {
		return 0, err
	}
	exponent := strings.Index("KMGTP", strings.ToUpper(match[2])) + 1
	if match[2] == "" {
		exponent = 0
	}
	bytes := number * math.Pow(1024, float64(exponent))
	if bytes >= math.MaxInt64 {
		return 0, fmt.Errorf("%q is too large", text)
	}

	return int64(bytes), nil
}

func FormatBytes(bytes int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	value, unit := float64(bytes), 0
	for value >= 1024 && unit < len(units)-1 {
		value /= 1024
		unit++
	}

	return strconv.FormatFloat(math.Round(value*100)/100, 'f', -1, 64) + " " + units[unit]
}

// Input returns values as the text that a form shows for editing.
func Input(fields []Field, values Values) map[string]any {
	input := map[string]any{}
	for _, field := range fields {
		value := values[field.Name]
		if size, ok := value.(int64); ok && field.Type == Bytes {
			value = exactBytes(size)
		}
		input[field.Name] = value
	}

	return input
}

// exactBytes uses the largest unit that divides bytes evenly, because FormatBytes rounds and saving a form would change the value.
func exactBytes(bytes int64) string {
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

		return FormatBytes(bytes)
	case f.Type == Select:
		for _, option := range f.Options {
			if option.Value == text {
				return option.Label
			}
		}
	}

	return text
}
