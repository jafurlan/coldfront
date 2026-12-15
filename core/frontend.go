// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package coldfront

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"html/template"
	"strings"

	"go.laravel.com/inertia"
	"go.laravel.com/urls"
	"go.laravel.com/view"
	"go.laravel.com/vite"
	"go.laravel.com/web"

	"coldfront.dev/core/models"
	"coldfront.dev/core/plugin"
)

// shared maps the modules that plugin scripts import to the host's copies, so that a page never loads React twice.
var shared = map[string]string{
	"react":             "resources/js/shared/react.ts",
	"react/jsx-runtime": "resources/js/shared/jsx-runtime.ts",
	"react-dom":         "resources/js/shared/react-dom.ts",
	"@inertiajs/react":  "resources/js/shared/inertia.ts",
	"@coldfront/ui":     "resources/js/shared/ui.ts",
}

// head renders the import map and the plugins' stylesheets. It must come before every module script on the page.
func head(ctx context.Context) (template.HTML, error) {
	var html strings.Builder

	imports := map[string]string{}
	for name, path := range shared {
		url, err := vite.From(ctx).Asset(path)
		if err != nil {
			return "", fmt.Errorf("coldfront: finding the shared module %s: %w", name, err)
		}
		imports[name] = url
	}
	// json.Marshal escapes <, so the JSON can't close the script element.
	encoded, err := json.Marshal(map[string]any{"imports": imports})
	if err != nil {
		return "", err
	}
	fmt.Fprintf(&html, "<script type=\"importmap\" nonce=\"%s\">%s</script>\n", template.HTMLEscapeString(vite.CSPNonce(ctx)), encoded)

	for _, manifest := range plugin.From(ctx).Manifests() {
		if manifest.Frontend != nil {
			href := view.VendorAsset(ctx, manifest.Name, "plugin.css")
			fmt.Fprintf(&html, "<link rel=\"stylesheet\" href=\"%s\">\n", template.HTMLEscapeString(href))
		}
	}

	return template.HTML(html.String()), nil
}

// Version identifies the host's build and every plugin's files, so that Inertia reloads open pages when either changes. Use it as the Version of the application's inertia.Middleware.
func Version(r *web.Request) string {
	hash, err := vite.From(r).ManifestHash()
	if err != nil {
		r.Report(fmt.Errorf("coldfront: reading the asset version: %w", err))
	}
	for _, manifest := range plugin.From(r).Manifests() {
		if manifest.Frontend != nil {
			hash += view.VendorAsset(r, manifest.Name, "plugin.js") + view.VendorAsset(r, manifest.Name, "plugin.css")
		}
	}

	return fmt.Sprintf("%x", sha256.Sum256([]byte(hash)))
}

type navGroup struct {
	Label string    `json:"label"`
	Items []navItem `json:"items"`
}

type navItem struct {
	Label string `json:"label"`
	URL   string `json:"url"`
}

type script struct {
	Plugin string `json:"plugin"`
	URL    string `json:"url"`
}

// Share returns the props that every ColdFront page needs. Call it from the Share function of the application's inertia.Middleware.
func Share(r *web.Request) (inertia.Props, error) {
	registry := plugin.From(r)
	var scripts []script
	for _, manifest := range registry.Manifests() {
		if manifest.Frontend != nil {
			scripts = append(scripts, script{manifest.Name, view.VendorAsset(r, manifest.Name, "plugin.js")})
		}
	}

	user := models.CurrentUser(r)
	nav, err := navigation(r, user, registry)
	if err != nil {
		return nil, err
	}

	return inertia.Props{"user": user, "plugins": scripts, "nav": nav}, nil
}

func navigation(ctx context.Context, user *models.User, registry *plugin.Registry) ([]navGroup, error) {
	if user == nil {
		return nil, nil
	}
	items := []plugin.NavItem{
		{Label: "Dashboard", Route: "home"},
		{Label: "Projects", Route: "projects.index"},
		{Label: "Allocations", Route: "allocations.index"},
		{Label: "Change requests", Route: "change-requests.index"},
		{Label: "Resources", Route: "resources.index"},
		{Label: "Users", Route: "users.index", AdminOnly: true},
		{Label: "Groups", Route: "groups.index", AdminOnly: true},
		{Label: "Tenants", Route: "tenants.index", AdminOnly: true},
		{Label: "Tags", Route: "tags.index", AdminOnly: true},
		{Label: "Custom fields", Route: "custom-fields.index", AdminOnly: true},
		{Label: "Change log", Route: "change-log.index", AdminOnly: true},
	}
	for _, manifest := range registry.Manifests() {
		items = append(items, manifest.Nav...)
	}

	everyone, administrators := navGroup{}, navGroup{Label: "Administration"}
	for _, item := range items {
		if item.AdminOnly && !user.IsAdmin {
			continue
		}
		url, err := urls.Route(ctx, item.Route)
		if err != nil {
			return nil, err
		}
		group := &everyone
		if item.AdminOnly {
			group = &administrators
		}
		group.Items = append(group.Items, navItem{item.Label, url})
	}
	nav := []navGroup{everyone}
	if len(administrators.Items) > 0 {
		nav = append(nav, administrators)
	}

	return nav, nil
}
