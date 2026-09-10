<!--
SPDX-FileCopyrightText: (C) University at Buffalo

SPDX-License-Identifier: Apache-2.0
-->

# The SPA-only architecture

This branch is a proof of concept, not a release. It answers one question: **what does ColdFront
look like if the React client is the only interface?** Everything that exists only to render HTML
on the server has been removed, and everything the client needed from that layer has been given a
home of its own.

It is meant to be read next to `d6ed11db` — the same codebase with both interfaces — to compare
the two approaches.

## What it costs and what it saves

| | Both interfaces | SPA only | |
|---|---:|---:|---|
| `src/coldfront` Python | 63,145 lines | 28,459 | −55% |
| `src/coldfront` Python files | 462 | 269 | −42% |
| Django apps | 10 | 6 | −40% |
| Django templates | 189 files | 11 | −94% |
| Legacy static bundle | 56 files | 0 | gone |
| Tests | 23,029 lines | 9,691 | −58% |
| Client source | — | 7,256 lines | new |

The eleven remaining templates are the SPA shell, the login page, four error pages, two
notification emails, `robots.txt` and the DRF browsable-API page. None of them is a page a
signed-in person navigates to.

Nine dependencies go: `crispy-forms`, `crispy-bootstrap5`, `django-cotton`, `django-tables2`,
`django-htmx`, plus `django-money`, `fpdf2`, `doi2bib` and `formencode` with the apps that used
them. `django-filter` stays — it backs API filtering, not the UI.

## Scope: only what the PoC needs

This branch keeps the dependency closure of the screens that exist, and nothing else. The client
references five models — `ras.allocation`, `ras.project`, `ras.projectuser`, `ras.projectinvite`
and `storage.storagequota` — so six Django apps remain: `users`, `core`, `tenancy`, `ras`,
`storage`, `spa`.

Four apps were deleted whole: **billing**, **ris**, **account** and **slurm**. Nothing outside them
held a ForeignKey into them, so they came out cleanly. `storage` stays because the SPA has a
StorageQuota tab on the allocation detail page and because `StorageQuota` is the allocation
extension the form tests exercise — the same mechanism `slurm` provided, which is why deleting
slurm cost no coverage once those tests were pointed at storage.

## The thing worth understanding before comparing

The hard part of this migration is not deleting templates. It is that in the two-interface build,
**the client reads the server's presentation layer for its own metadata.** Three couplings, all
invisible until you try to remove the UI:

- `meta.columns` came from the django-tables2 class for the model, resolved by naming convention.
- `meta.actions` came from the list view class's `actions` tuple.
- `meta.views` (detail tabs) came from `registry["views"]` and `ViewTab`.

Delete the view layer and the client loses its columns, its bulk-action bar and its tabs. That is
the real bill for the strangler pattern, and it is why this branch had to replace those three
sources rather than simply drop them.

Here they come from the API's own definitions:

| Client needs | Two-interface source | SPA-only source |
|---|---|---|
| Columns | `<app>.tables.<Model>Table` | the serializer's fields; defaults are `Meta.brief_fields` |
| Actions | list view class `.actions` | the bulk operations `ColdFrontModelViewSet` implements |
| Tabs | `register_model_view` + `ViewTab` | the model's declared features, plus whatever the client registered |
| Object URL | `display_url`, reversing a Django UI route | gone; the client builds its own links |
| Navigation | URL names reversed at import | model + action, no URLs anywhere |

The direction of dependency reverses. In the two-interface build the API describes the UI. Here the
UI is described by the API, and there is no second declaration for the two to drift apart.

## What stayed, and why

**Django forms stayed.** This is the one place the server-rendered layer earned its keep.
`AllocationBaseForm` builds its fields from the selected resource's JSON Schema plus each
extension's `requestable_fields`, gates properties behind `requiredAction` permissions, and
disables a related field when its FK target is unset. `AllocationSerializer` has no notion of
extensions at all — `_create_extensions` lives on the form — so a serializer-based write would have
needed a second implementation of `attr_`/`ext_`/`rel_` handling.

So `GET …/form-schema/` describes the real form and `POST …/form-submit/` runs it. What changed is
the *registration*: `register_model_view` registered eight view classes per model because each
rendered a page. `coldfront/spa/forms.py` registers a `FormSpec` — a form class, what to fill in
before binding, and for the views that were workflow transitions, which transition to run:

```python
register_form(
    Allocation,
    FormSpec(
        name="request",
        form=ras_forms.AllocationRequestForm,
        prepare=_own,
        flow=flows.AllocationStatusFlow,
        transition="request",
    ),
)
```

Five specs replace the whole `coldfront/views/generic/` layer, for the screens this build has.

**Filtersets stayed**, and moved out of `coldfront/views/` to `coldfront/filtersets.py`, where they
always belonged — they back `filterset_class` on the API viewsets, not a page.

**Flow actions stayed**, minus their button halves. `ObjectAction` carried both API metadata (name,
label, permission) and presentation (`template_name`, `url_kwargs`, icon). The first half is now
`FlowAction` in `coldfront/flows/actions.py`.

## New modules

| Module | Replaces |
|---|---|
| `coldfront/spa/forms.py` | `register_model_view` for the forms the client renders |
| `coldfront/spa/routes.py` | `get_absolute_url`'s Django-URL reversal |
| `coldfront/api/routes.py` | `coldfront/views/utils.py`, REST half only |
| `coldfront/filtersets.py`, `coldfront/filters.py` | the same files under `views/` |
| `coldfront/flows/actions.py` | `views/object_actions.py`, minus the button |
| `coldfront/utils/markdown.py` | a template filter two models needed |
| `coldfront/auth/views.py` | the login view from the deleted `account` app |

## The plugin contract

The Django-side extension surface is gone: `PluginTemplateExtension`, `register_table_column`,
`PluginMenu`, `PluginMenuItem`, and a plugin's `urls.py`/`views.py`. What remains is
`PluginUIEntry` — a built ESM bundle the browser loads — with the same six extension points the
two-interface build offers: routes, object tabs, slots, table columns, nav menus and nav items.

`pip install` plus a restart is still the whole deployment story, and it is now the *only* one: a
plugin cannot contribute a server-rendered page because there are none.

## What this build does not carry

Honest list. These are screens the two-interface build has and this one does not, because the SPA
had not reached them:

- **Whole product areas.** Billing, publications and funding (`ris`), API tokens and the user
  profile (`account`), and Slurm are gone entirely, not merely screenless. On a branch that will
  ship this would be wrong; for a comparison it is the honest floor.
- **Models**: of what remains, only Project and Allocation have list, detail and form pages. The
  rest have a REST API and no screens. `meta`, `filters` and `form-schema` are generic, so a model
  needs a route and a registry entry rather than a page.
- **Stage 3 features**: delete, bulk edit/import/delete, changelog and comments tab *contents*, the
  filter UI, saved filters, table column config. The APIs for the last three exist
  (`/filters/`, `usersConfigPartialUpdate`, `usersConfigDestroy`); the screens do not.
- **Invite acceptance.** The email now links to `/app/invites/accept/<code>`, a route that does not
  exist yet. This is the one place the branch knowingly points at a missing page rather than
  breaking the flow that sends it.
- **Workflow transition buttons** on the allocation detail page. `/api/…/{id}/form-submit/?view=…`
  performs them; nothing calls it.
- **Notification sending**, the account/profile pages, and the resource pages.

## Verification

869 Python tests pass (down from 2,669 — the difference is HTML view tests plus the four deleted
apps' suites). The
client typechecks, lints and builds. The OpenAPI schema regenerates with 0 errors and the generated
client is current.

**No JavaScript tests exist**, here or on the two-interface branch. The client is ~7,300 lines and
nothing automated exercises it. That is the largest untested surface in either architecture and the
most important thing to weigh when comparing them.
