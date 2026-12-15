// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package bootstrap

import (
	"coldfront.dev/core/plugin"
	"coldfront.dev/plugins/allocationsummary"
	"coldfront.dev/plugins/billing"
	"coldfront.dev/plugins/catalog"
	"coldfront.dev/plugins/research"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"
)

// Plugins lists the plugins compiled into this site.
func Plugins() []plugin.Plugin {
	return []plugin.Plugin{
		storage.New(storage.DemoClient{}),
		slurm.New(slurm.DemoClient{}),
		catalog.New(),
		allocationsummary.New(),
		billing.New("cost_center"),
		research.New(research.Crossref{}, research.NSF{}),
	}
}
