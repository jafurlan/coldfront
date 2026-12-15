// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package comments

import (
	"context"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"coldfront.dev/core/discussions"
	"coldfront.dev/core/models"
)

type newComment struct {
	Body string `json:"body"`
}

func (f *newComment) Rules() validation.Rules {
	return validation.For(f, rule.Field(&f.Body, rule.Required, rule.Max(5000)).Label("comment"))
}

func Store(r *web.Request) *web.Response {
	id, err := r.PathInt("record")
	if err != nil {
		return web.Fail(err)
	}
	subject, err := model.FindMorph[models.Subject](r, r.PathValue("type"), id)
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, subject.AuthorizeView); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[newComment]()
	if err != nil {
		return web.Fail(err)
	}

	comment := models.Comment{
		CommentableType: subject.MorphName(), CommentableID: id, UserID: models.CurrentUser(r).ID, Body: form.Body,
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Create(ctx, &comment) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	comment, err := model.FromRoute[models.Comment](r, "comment")
	if err != nil {
		return web.Fail(err)
	}
	if !discussions.MayDelete(models.CurrentUser(r), &comment) {
		return web.Fail(auth.DenyAsNotFound())
	}
	if err := db.Transaction(r, func(ctx context.Context) error { return model.Delete(ctx, &comment) }); err != nil {
		return web.Fail(err)
	}

	return web.Back()
}
