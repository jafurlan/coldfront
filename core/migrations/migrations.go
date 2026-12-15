// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
	"go.laravel.com/session"
	"go.laravel.com/workflow"
)

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000003_create_workflow_tables", Run: createWorkflowTables},
	{Name: "2026_12_14_100000_create_projects_table", Run: createProjectsTable},
	{Name: "2026_12_14_100100_create_project_users_table", Run: createProjectUsersTable},
	{Name: "2026_12_14_100200_create_allocations_table", Run: createAllocationsTable},
	{Name: "2026_12_14_100300_create_custom_fields_table", Run: createCustomFieldsTable},
	{Name: "2026_12_14_100400_create_audit_entries_table", Run: createAuditEntriesTable},
	{Name: "2026_12_15_100000_create_change_requests_table", Run: createChangeRequestsTable},
	{Name: "2026_12_16_100000_create_end_reminders_table", Run: createEndRemindersTable},
	{Name: "2026_12_16_100100_create_usage_records_table", Run: createUsageRecordsTable},
	{Name: "2026_12_18_100000_create_tenants_tables", Run: createTenantsTables},
	{Name: "2026_12_18_100100_create_project_invitations_table", Run: createProjectInvitationsTable},
	{Name: "2026_12_18_100200_create_comments_table", Run: createCommentsTable},
	{Name: "2026_12_18_100300_create_tags_tables", Run: createTagsTables},
	{Name: "2026_12_19_100000_add_usernames_to_users", Run: addUsernames},
	{Name: "2026_12_19_100100_create_groups_tables", Run: createGroupsTables},
	{Name: "2026_12_19_100200_add_decision_to_comments", Run: addDecision},
}

func createUsersTable(ctx context.Context) error {
	err := schema.Create(ctx, "users", func(table *schema.Blueprint) {
		table.ID()
		table.String("name")
		table.String("email").Unique()
		table.Boolean("is_admin").Default(false)
		table.Timestamp("email_verified_at").Nullable()
		table.String("password")
		table.RememberToken()
		table.Timestamps()
	})
	if err != nil {
		return err
	}

	return session.CreateTable(ctx)
}

func createWorkflowTables(ctx context.Context) error {
	return workflow.CreateTables(ctx)
}

func createProjectsTable(ctx context.Context) error {
	return schema.Create(ctx, "projects", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("owner_id").References("users").RestrictOnDelete()
		table.String("name")
		table.Text("description").Nullable()
		table.JSONB("custom_fields")
		table.Timestamps()
	})
}

func createProjectUsersTable(ctx context.Context) error {
	return schema.Create(ctx, "project_users", func(table *schema.Blueprint) {
		table.ForeignID("project_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()

		table.Unique("project_id", "user_id")
	})
}

func createAllocationsTable(ctx context.Context) error {
	return schema.Create(ctx, "allocations", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("project_id").Constrained().RestrictOnDelete()
		table.ForeignID("requester_id").References("users").RestrictOnDelete()
		table.Morphs("resource")
		table.String("status").Index()
		table.Text("justification")
		table.Date("starts_on").Nullable()
		table.Date("ends_on").Nullable()
		table.JSONB("custom_fields")
		table.Timestamps()
	})
}

func createCustomFieldsTable(ctx context.Context) error {
	return schema.Create(ctx, "custom_fields", func(table *schema.Blueprint) {
		table.ID()
		table.String("subject")
		table.String("name")
		table.String("label")
		table.String("type")
		table.Boolean("required").Default(false)
		table.JSONB("options")
		table.Timestamps()

		table.Unique("subject", "name")
	})
}

func createAuditEntriesTable(ctx context.Context) error {
	return schema.Create(ctx, "audit_entries", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
		table.String("subject_type")
		table.BigInteger("subject_id")
		table.String("action")
		table.JSONB("changes")
		table.Timestamp("created_at")

		table.Index("subject_type", "subject_id")
	})
}

func createChangeRequestsTable(ctx context.Context) error {
	return schema.Create(ctx, "change_requests", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Constrained().CascadeOnDelete()
		table.ForeignID("requester_id").References("users").RestrictOnDelete()
		table.String("status").Index()
		table.Text("reason")
		table.Date("ends_on").Nullable()
		table.JSONB("extension")
		table.JSONB("changes")
		table.Timestamps()
	})
}

func createEndRemindersTable(ctx context.Context) error {
	return schema.Create(ctx, "end_reminders", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Constrained().CascadeOnDelete()
		table.Date("ends_on")
		table.Integer("days")
		table.Timestamps()

		table.Unique("allocation_id", "ends_on", "days")
	})
}

func createUsageRecordsTable(ctx context.Context) error {
	return schema.Create(ctx, "usage_records", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("allocation_id").Constrained().CascadeOnDelete()
		table.Date("recorded_on")
		table.BigInteger("used")
		table.BigInteger("allowance")
		table.Timestamps()

		table.Unique("allocation_id", "recorded_on")
	})
}

func createTenantsTables(ctx context.Context) error {
	err := schema.Create(ctx, "tenants", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("parent_id").Nullable().References("tenants").RestrictOnDelete()
		table.String("name")
		table.Timestamps()
	})
	if err != nil {
		return err
	}
	err = schema.Create(ctx, "tenant_managers", func(table *schema.Blueprint) {
		table.ForeignID("tenant_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()

		table.Unique("tenant_id", "user_id")
	})
	if err != nil {
		return err
	}
	err = schema.Create(ctx, "resource_tenants", func(table *schema.Blueprint) {
		table.ID()
		table.String("resource_type")
		table.BigInteger("resource_id")
		table.ForeignID("tenant_id").Constrained().RestrictOnDelete()
		table.Timestamps()

		table.Unique("resource_type", "resource_id")
	})
	if err != nil {
		return err
	}

	return schema.Alter(ctx, "projects", func(table *schema.Blueprint) {
		table.ForeignID("tenant_id").Nullable().Constrained().RestrictOnDelete()
		table.Index("tenant_id")
	})
}

func createProjectInvitationsTable(ctx context.Context) error {
	return schema.Create(ctx, "project_invitations", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("project_id").Constrained().CascadeOnDelete()
		table.ForeignID("inviter_id").References("users").CascadeOnDelete()
		table.String("email")
		table.Timestamp("expires_at")
		table.Timestamp("accepted_at").Nullable()
		table.Timestamps()

		table.Unique("project_id", "email")
	})
}

func createCommentsTable(ctx context.Context) error {
	return schema.Create(ctx, "comments", func(table *schema.Blueprint) {
		table.ID()
		table.Morphs("commentable")
		table.ForeignID("user_id").Constrained().RestrictOnDelete()
		table.Text("body")
		table.Timestamps()
	})
}

func createTagsTables(ctx context.Context) error {
	err := schema.Create(ctx, "tags", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.String("color")
		table.Timestamps()
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "taggables", func(table *schema.Blueprint) {
		table.ForeignID("tag_id").Constrained().CascadeOnDelete()
		table.Morphs("taggable")

		table.Unique("tag_id", "taggable_type", "taggable_id")
	})
}

// addUsernames gives existing users a name made from their email address. Two users can have the same one, so all but the first get their ID added.
func addUsernames(ctx context.Context) error {
	err := schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("username").Nullable()
		table.Timestamp("deactivated_at").Nullable()
	})
	if err != nil {
		return err
	}
	for _, query := range []string{
		`update users set username = left(regexp_replace(lower(split_part(email, '@', 1)), '[^a-z0-9._-]+', '-', 'g'), 20)`,
		`update users set username = 'u' || username where username !~ '^[a-z]'`,
		`update users set username = username || '-' || id where exists (select 1 from users other where other.username = users.username and other.id < users.id)`,
	} {
		if _, err := db.Exec(ctx, query); err != nil {
			return err
		}
	}

	return schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.String("username").Change()
		table.Unique("username")
	})
}

func createGroupsTables(ctx context.Context) error {
	err := schema.Create(ctx, "groups", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Unique()
		table.String("description").Nullable()
		table.Timestamps()
	})
	if err != nil {
		return err
	}
	err = schema.Create(ctx, "group_users", func(table *schema.Blueprint) {
		table.ForeignID("group_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()

		table.Unique("group_id", "user_id")
	})
	if err != nil {
		return err
	}

	return schema.Alter(ctx, "projects", func(table *schema.Blueprint) {
		table.ForeignID("group_id").Nullable().Constrained().RestrictOnDelete()
		table.Index("group_id")
	})
}

func addDecision(ctx context.Context) error {
	return schema.Alter(ctx, "comments", func(table *schema.Blueprint) {
		table.String("decision").Nullable()
	})
}
