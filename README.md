# ColdFront — Inertia.js frontend (comparison branch)

**This branch is not ColdFront.** It is a deliberately stripped copy kept for comparing frontend
approaches: everything that is not needed by the routes ported to React via Inertia.js has been
deleted, so that what remains is the Inertia implementation and nothing else.

What is here:

| | |
|---|---|
| **Pages** | Allocation list / detail / edit, its Change Requests, Storage Quota and Slurm Association tabs, Project list / detail / edit and its five child tabs, plus two example plugins |
| **Props contract** | `src/coldfront/inertia/` — objects, tables, forms, actions, tabs, breadcrumbs, slots, shared props |
| **View hook** | `src/coldfront/views/generic/base.py` — `inertia = True` and `render_page()` |
| **React app** | `src/coldfront/static/src/inertia/` — Tailwind v4, shadcn/ui, TanStack Table and Form |
| **Plugin contract** | `inertia_bundle` / `inertia_styles` / `PluginComponentExtension` + the shared-runtime import map |

What is gone: the Django template UI in full (all 190 templates, Bootstrap, HTMX, django-cotton,
the legacy TypeScript and SCSS entry), every view that rendered one, the `billing` app, the Django
admin, the browsable REST API, and the docs site. `docs/react-frontend.md` is kept because it is
the plugin frontend contract.

The one page that is still a Django template is `/login`: it runs before there is a session, so
making it React would put the bundle in front of signing in. It is written against `inertia.css`,
not Bootstrap.

```bash
uv sync --group dev
npm --prefix src/coldfront/static install && npm --prefix src/coldfront/static run build
COLDFRONT_ENV=.env.testing uv run -m pytest
DEBUG=True SESSION_COOKIE_SECURE=False uv run coldfront runserver
```

---

# ColdFront - Resource Allocation System

[![Documentation Status](https://readthedocs.org/projects/coldfront/badge/?version=latest)](https://coldfront.readthedocs.io/en/latest/?badge=latest)

ColdFront is an open source resource and allocation management system designed to provide a central portal for administration, reporting, and measuring scientific impact of cyberinfrastructure resources. ColdFront was created to help high performance computing (HPC) centers manage access to a diverse set of resources across large groups of users and provide a rich set of extensible meta data for comprehensive reporting. The flexiblity of ColdFront allows centers to manage and automate their policies and procedures within the framework provided or extend the functionality with [plugins](docs/pages/index.md#extensibility).  ColdFront is written in Python and released under the Apache 2.0 license.

## WARNING UNDER HEAVY DEVELOPMENT

This is the development version of ColdFront currently undergoing heavy development. This is not ready for production use. If you'd like to test out the next version, here's how to get started:

From new database:
```
$ git clone https://github.com/coldfront/coldfront.git
$ cd coldfront
$ git checkout dev/2.0.x
$ uv sync --group docs --group dev --extra initializer
$ DEBUG=True uv run coldfront initial_setup
$ DEBUG=True PLUGINS="coldfront_initializer" uv run coldfront load_test_data
$ DEBUG=True uv run coldfront runserver

# Running the tests:
$ COLDFRONT_ENV=.env.testing uv run -m coverage run -m pytest
```

## Getting Started

* [Official documentation](https://docs.coldfront.dev)
* [Wiki](https://github.com/coldfront/coldfront/wiki)
* [Get Involed](https://coldfront.dev/community/)

## Credits

ColdFront (as of v2.0.0) includes code adopted from [NetBox](https://github.com/netbox-community/netbox). See the NOTICE file. 

## License

ColdFront is released under the Apache 2.0 license. See REUSE.toml.
