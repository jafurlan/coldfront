import { jsxs as r, jsx as n } from "react/jsx-runtime";
import { Card as y, CardHeader as N, CardTitle as v, CardContent as b, Button as p, Skeleton as j, Alert as D, AlertTitle as A, AlertDescription as C, Badge as P } from "@coldfront/ui";
import { useSyncExternalStore as E } from "react";
import { queryOptions as T, useQuery as k } from "@tanstack/react-query";
import { Link as I } from "@tanstack/react-router";
const m = "coldfront.plugin.project_summary.expiringWithinDays", F = 30, g = /* @__PURE__ */ new Set();
function O(e) {
  return g.add(e), () => {
    g.delete(e);
  };
}
function $() {
  try {
    return window.localStorage.getItem(m);
  } catch {
    return null;
  }
}
function f(e) {
  try {
    e === null ? window.localStorage.removeItem(m) : window.localStorage.setItem(m, String(e));
  } catch {
  }
  for (const t of g)
    t();
}
function S(e) {
  const t = Number(e.config.expiring_within_days);
  return Number.isFinite(t) && t > 0 ? Math.floor(t) : F;
}
function w() {
  return E(O, $, () => null);
}
function _(e) {
  const t = Number(w());
  return Number.isFinite(t) && t > 0 ? Math.floor(t) : S(e);
}
function G({ host: e }) {
  const t = _(e), i = S(e), s = w() !== null;
  return /* @__PURE__ */ r("div", { className: "flex max-w-xl flex-col gap-6", children: [
    /* @__PURE__ */ r("div", { children: [
      /* @__PURE__ */ n("h1", { className: "text-2xl font-semibold tracking-tight", children: "Project allocation summary" }),
      /* @__PURE__ */ n("p", { className: "text-sm text-muted-foreground", children: "Settings for the summary card on project pages." })
    ] }),
    /* @__PURE__ */ r(y, { children: [
      /* @__PURE__ */ n(N, { children: /* @__PURE__ */ n(v, { children: "Expiry warning" }) }),
      /* @__PURE__ */ n(b, { children: /* @__PURE__ */ r(
        "form",
        {
          className: "flex flex-col gap-4",
          onSubmit: (a) => {
            a.preventDefault();
            const l = Number(new FormData(a.currentTarget).get("days"));
            Number.isFinite(l) && l > 0 && f(Math.floor(l));
          },
          children: [
            /* @__PURE__ */ r("label", { className: "flex flex-col gap-1", htmlFor: "project-summary-days", children: [
              /* @__PURE__ */ n("span", { className: "text-sm font-medium", children: "Warn about allocations ending within" }),
              /* @__PURE__ */ r("span", { className: "flex items-center gap-2", children: [
                /* @__PURE__ */ n(
                  "input",
                  {
                    id: "project-summary-days",
                    name: "days",
                    type: "number",
                    min: 1,
                    max: 365,
                    defaultValue: t,
                    className: "h-9 w-24 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  },
                  t
                ),
                /* @__PURE__ */ n("span", { className: "text-sm text-muted-foreground", children: "days" })
              ] })
            ] }),
            /* @__PURE__ */ r("div", { className: "flex items-center gap-2", children: [
              /* @__PURE__ */ n(p, { type: "submit", size: "sm", children: "Save" }),
              s && /* @__PURE__ */ r(
                p,
                {
                  type: "button",
                  variant: "ghost",
                  size: "sm",
                  onClick: () => {
                    f(null);
                  },
                  children: [
                    "Reset to ",
                    i,
                    " days"
                  ]
                }
              )
            ] })
          ]
        }
      ) })
    ] }),
    /* @__PURE__ */ n("p", { className: "text-xs text-muted-foreground", children: s ? `Saved in this browser. This deployment's default is ${i} days.` : `Using this deployment's default of ${i} days, set in PLUGINS_CONFIG.` })
  ] });
}
const q = ["requested", "renew"], B = 5;
function H(e) {
  return e.toISOString().slice(0, 10);
}
function L(e) {
  const t = /* @__PURE__ */ new Date();
  return t.setHours(0, 0, 0, 0), Math.round(((/* @__PURE__ */ new Date(`${e}T00:00:00`)).getTime() - t.getTime()) / 864e5);
}
function M(e, t, i) {
  return T({
    queryKey: ["project_summary", t, i],
    queryFn: async () => {
      const s = /* @__PURE__ */ new Date();
      s.setDate(s.getDate() + i);
      const a = (o) => e.api.get("ras/allocations/", {
        project_id: t,
        status: o,
        limit: 1
      }).then((c) => c.count), [l, u, d] = await Promise.all([
        a("active"),
        Promise.all(q.map(a)),
        e.api.get("ras/allocations/", {
          project_id: t,
          status: "active",
          end_date: H(s),
          ordering: "end_date",
          limit: B,
          fields: "id,display,slug,end_date"
        })
      ]);
      return {
        active: l,
        pending: u.reduce((o, c) => o + c, 0),
        expiring: d.results,
        expiringCount: d.count
      };
    }
  });
}
function h({ label: e, value: t }) {
  return /* @__PURE__ */ r("div", { className: "flex flex-col gap-1", children: [
    /* @__PURE__ */ n("span", { className: "text-2xl font-semibold tabular-nums", children: t }),
    /* @__PURE__ */ n("span", { className: "text-xs uppercase tracking-wide text-muted-foreground", children: e })
  ] });
}
function R({ allocation: e }) {
  if (e.end_date === null)
    return null;
  const t = L(e.end_date), i = t < 0;
  return /* @__PURE__ */ r("li", { className: "flex items-baseline justify-between gap-3 py-1", children: [
    /* @__PURE__ */ n(
      I,
      {
        to: "/ras/allocations/$id",
        params: { id: String(e.id) },
        className: "truncate text-sm text-primary hover:underline",
        children: e.slug || e.display
      }
    ),
    /* @__PURE__ */ n(P, { variant: i ? "destructive" : t <= 7 ? "warning" : "secondary", children: i ? `${-t} days ago` : `in ${t} days` })
  ] });
}
function U({ object: e, host: t }) {
  const i = _(t), s = e?.id ?? 0, a = k(M(t, s, i));
  if (a.isPending)
    return /* @__PURE__ */ n(j, { className: "h-48 w-full" });
  if (a.isError)
    return /* @__PURE__ */ r(D, { variant: "destructive", children: [
      /* @__PURE__ */ n(A, { children: "Allocation summary unavailable" }),
      /* @__PURE__ */ n(C, { children: a.error.message })
    ] });
  const { active: l, pending: u, expiring: d, expiringCount: o } = a.data;
  return /* @__PURE__ */ r(y, { children: [
    /* @__PURE__ */ n(N, { children: /* @__PURE__ */ n(v, { children: "Allocation summary" }) }),
    /* @__PURE__ */ r(b, { className: "flex flex-col gap-6", children: [
      /* @__PURE__ */ r("div", { className: "flex gap-8", children: [
        /* @__PURE__ */ n(h, { label: "Active", value: l }),
        /* @__PURE__ */ n(h, { label: "Pending", value: u })
      ] }),
      /* @__PURE__ */ r("div", { children: [
        /* @__PURE__ */ r("p", { className: "mb-1 text-xs uppercase tracking-wide text-muted-foreground", children: [
          "Ending within ",
          i,
          " days"
        ] }),
        o === 0 ? /* @__PURE__ */ n("p", { className: "text-sm text-muted-foreground", children: "Nothing expiring soon." }) : /* @__PURE__ */ n("ul", { className: "divide-y divide-border", children: d.map((c) => /* @__PURE__ */ n(R, { allocation: c }, c.id)) }),
        o > d.length && /* @__PURE__ */ r("p", { className: "pt-2 text-xs text-muted-foreground", children: [
          "and ",
          o - d.length,
          " more"
        ] })
      ] })
    ] })
  ] });
}
const V = {
  id: "project_summary_plugin",
  version: "1.0.0",
  sdk: "^1.1"
};
function x(e, t, i) {
  function s(a) {
    return /* @__PURE__ */ n(e, { ...a, host: t });
  }
  return s.displayName = i, s;
}
function X(e) {
  e.slots.add("object.detail.right", {
    id: "allocation-summary",
    models: ["ras.project"],
    component: x(U, e, "ProjectAllocationSummary")
  }), e.routes.add({
    path: "settings",
    component: x(G, e, "ProjectSummarySettings")
  }), e.nav.addItem("Project summary", { label: "Settings", path: "settings" });
}
export {
  X as default,
  V as manifest
};
