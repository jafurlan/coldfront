// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package storage

import (
	"context"
	"hash/fnv"
	"log/slog"
)

// Client talks to a storage system. SetQuota and RemoveQuota must succeed when repeated.
type Client interface {
	SetQuota(ctx context.Context, path string, bytes int64) error
	RemoveQuota(ctx context.Context, path string) error
	Usage(ctx context.Context, path string, limit int64) (int64, error)
}

// DemoClient stands in for a storage system. It logs changes and makes up a steady usage for each path.
type DemoClient struct{}

func (DemoClient) SetQuota(ctx context.Context, path string, bytes int64) error {
	slog.InfoContext(ctx, "demo storage: set quota", "path", path, "bytes", bytes)

	return nil
}

func (DemoClient) RemoveQuota(ctx context.Context, path string) error {
	slog.InfoContext(ctx, "demo storage: removed quota", "path", path)

	return nil
}

func (DemoClient) Usage(_ context.Context, path string, limit int64) (int64, error) {
	hash := fnv.New32a()
	_, _ = hash.Write([]byte(path))

	return limit / 100 * int64(20+hash.Sum32()%70), nil
}
