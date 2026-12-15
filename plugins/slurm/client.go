// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package slurm

import (
	"context"
	"hash/fnv"
	"log/slog"
)

// Account is the state that Slurm should have for one allocation.
type Account struct {
	Cluster string
	Name    string
	// Partition is empty when the account may use the whole cluster.
	Partition string
	// QOS is empty when jobs use the cluster's default.
	QOS        string
	CPUMinutes int64
	// Users holds email addresses. The client matches them to Slurm users, because ColdFront stores no login names.
	Users []string
}

// Client talks to Slurm's accounting database. SetAccount replaces everything about the account, and both it and RemoveAccount must succeed when repeated.
type Client interface {
	SetAccount(ctx context.Context, account Account) error
	RemoveAccount(ctx context.Context, cluster, name string) error
	UsedCPUMinutes(ctx context.Context, account Account) (int64, error)
}

// DemoClient stands in for Slurm. It logs changes and makes up a steady usage for each account.
type DemoClient struct{}

func (DemoClient) SetAccount(ctx context.Context, account Account) error {
	slog.InfoContext(ctx, "demo slurm: set account", "cluster", account.Cluster, "account", account.Name, "partition", account.Partition, "cpu_minutes", account.CPUMinutes, "users", len(account.Users))

	return nil
}

func (DemoClient) RemoveAccount(ctx context.Context, cluster, name string) error {
	slog.InfoContext(ctx, "demo slurm: removed account", "cluster", cluster, "account", name)

	return nil
}

func (DemoClient) UsedCPUMinutes(_ context.Context, account Account) (int64, error) {
	hash := fnv.New32a()
	_, _ = hash.Write([]byte(account.Cluster + account.Name))

	return account.CPUMinutes / 100 * int64(10+hash.Sum32()%80), nil
}
