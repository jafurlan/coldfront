import { jsxs as i, jsx as n, Fragment as x } from "react/jsx-runtime";
import { Card as w, CardHeader as v, CardTitle as S, CardContent as D, Button as y, Skeleton as A, Alert as P, AlertTitle as E, AlertDescription as T, cn as f } from "@coldfront/ui";
import { useSyncExternalStore as $ } from "react";
import { queryOptions as F, useQuery as I } from "@tanstack/react-query";
import { Link as k } from "@tanstack/react-router";
const g = "coldfront.plugin.project_summary.expiringWithinDays", M = 30, h = /* @__PURE__ */ new Set();
function O(e) {
  return h.add(e), () => {
    h.delete(e);
  };
}
function R() {
  try {
    return window.localStorage.getItem(g);
  } catch {
    return null;
  }
}
function b(e) {
  try {
    e === null ? window.localStorage.removeItem(g) : window.localStorage.setItem(g, String(e));
  } catch {
  }
  for (const t of h)
    t();
}
function _(e) {
  const t = Number(e.config.expiring_within_days);
  return Number.isFinite(t) && t > 0 ? Math.floor(t) : M;
}
function j() {
  return $(O, R, () => null);
}
function C(e) {
  const t = Number(j());
  return Number.isFinite(t) && t > 0 ? Math.floor(t) : _(e);
}
function G({ host: e }) {
  const t = C(e), r = _(e), a = j() !== null;
  return /* @__PURE__ */ i("div", { className: "flex max-w-xl flex-col gap-6", children: [
    /* @__PURE__ */ i("div", { children: [
      /* @__PURE__ */ n("h1", { className: "text-2xl font-semibold tracking-tight", children: "Project allocation summary" }),
      /* @__PURE__ */ n("p", { className: "text-sm text-muted-foreground", children: "Settings for the summary card on project pages." })
    ] }),
    /* @__PURE__ */ i(w, { children: [
      /* @__PURE__ */ n(v, { children: /* @__PURE__ */ n(S, { children: "Expiry warning" }) }),
      /* @__PURE__ */ n(D, { children: /* @__PURE__ */ i(
        "form",
        {
          className: "flex flex-col gap-4",
          onSubmit: (s) => {
            s.preventDefault();
            const o = Number(new FormData(s.currentTarget).get("days"));
            Number.isFinite(o) && o > 0 && b(Math.floor(o));
          },
          children: [
            /* @__PURE__ */ i("label", { className: "flex flex-col gap-1", htmlFor: "project-summary-days", children: [
              /* @__PURE__ */ n("span", { className: "text-sm font-medium", children: "Warn about allocations ending within" }),
              /* @__PURE__ */ i("span", { className: "flex items-center gap-2", children: [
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
            /* @__PURE__ */ i("div", { className: "flex items-center gap-2", children: [
              /* @__PURE__ */ n(y, { type: "submit", size: "sm", children: "Save" }),
              a && /* @__PURE__ */ i(
                y,
                {
                  type: "button",
                  variant: "ghost",
                  size: "sm",
                  onClick: () => {
                    b(null);
                  },
                  children: [
                    "Reset to ",
                    r,
                    " days"
                  ]
                }
              )
            ] })
          ]
        }
      ) })
    ] }),
    /* @__PURE__ */ n("p", { className: "text-xs text-muted-foreground", children: a ? `Saved in this browser. This deployment's default is ${r} days.` : `Using this deployment's default of ${r} days, set in PLUGINS_CONFIG.` })
  ] });
}
const L = ["requested", "renew"], q = 5;
function H(e) {
  return e.toISOString().slice(0, 10);
}
function U(e) {
  const t = /* @__PURE__ */ new Date();
  return t.setHours(0, 0, 0, 0), Math.round(((/* @__PURE__ */ new Date(`${e}T00:00:00`)).getTime() - t.getTime()) / 864e5);
}
function W(e, t, r) {
  return F({
    queryKey: ["project_summary", t, r],
    queryFn: async () => {
      const a = /* @__PURE__ */ new Date();
      a.setDate(a.getDate() + r);
      const s = (l) => e.api.get("ras/allocations/", {
        project_id: t,
        status: l,
        limit: 1
      }).then((d) => d.count), [o, c, u] = await Promise.all([
        s("active"),
        Promise.all(L.map(s)),
        e.api.get("ras/allocations/", {
          project_id: t,
          status: "active",
          end_date: H(a),
          ordering: "end_date",
          limit: q,
          fields: "id,display,slug,end_date"
        })
      ]);
      return {
        active: o,
        pending: c.reduce((l, d) => l + d, 0),
        expiring: u.results,
        expiringCount: u.count
      };
    }
  });
}
function m(e, t) {
  return `${e} ${t}${e === 1 ? "" : "s"}`;
}
function z(e) {
  return e < 0 ? `ended ${m(-e, "day")} ago` : e === 0 ? "ends today" : `${m(e, "day")} left`;
}
function B(e) {
  const t = /* @__PURE__ */ new Date();
  return t.setDate(t.getDate() + e), t.toLocaleDateString(void 0, { day: "numeric", month: "short" });
}
function K({ days: e, withinDays: t }) {
  const r = e < 0, a = r ? 0 : Math.min(1, Math.max(e, 0) / Math.max(t, 1));
  return /* @__PURE__ */ n(
    "div",
    {
      "aria-hidden": !0,
      className: f(
        "mt-1.5 h-1 w-full overflow-hidden rounded-full",
        r ? "bg-destructive/25" : "bg-muted"
      ),
      children: /* @__PURE__ */ n(
        "div",
        {
          className: f("h-full rounded-full", e <= 7 ? "bg-warning" : "bg-primary"),
          style: { width: `${String(Math.round(a * 100))}%` }
        }
      )
    }
  );
}
function Q({ allocation: e, withinDays: t }) {
  if (e.end_date === null)
    return null;
  const r = U(e.end_date);
  return /* @__PURE__ */ i("li", { children: [
    /* @__PURE__ */ i("div", { className: "flex items-baseline justify-between gap-4", children: [
      /* @__PURE__ */ n(
        k,
        {
          to: "/ras/allocations/$id",
          params: { id: String(e.id) },
          className: "truncate text-sm hover:underline",
          children: e.slug || e.display
        }
      ),
      /* @__PURE__ */ n(
        "span",
        {
          className: f(
            "shrink-0 text-sm tabular-nums",
            r < 0 ? "font-medium text-destructive" : r <= 7 ? "font-medium text-warning-foreground" : "text-muted-foreground"
          ),
          children: z(r)
        }
      )
    ] }),
    /* @__PURE__ */ n(K, { days: r, withinDays: t })
  ] });
}
function Y({ object: e, host: t }) {
  const r = C(t), a = e?.id ?? 0, s = I(W(t, a, r));
  if (s.isPending)
    return /* @__PURE__ */ n(A, { className: "h-56 w-full" });
  if (s.isError)
    return /* @__PURE__ */ i(P, { variant: "destructive", children: [
      /* @__PURE__ */ n(E, { children: "Allocation summary unavailable" }),
      /* @__PURE__ */ n(T, { children: s.error.message })
    ] });
  const { active: o, pending: c, expiring: u, expiringCount: l } = s.data, d = l - u.length;
  return /* @__PURE__ */ i(w, { children: [
    /* @__PURE__ */ i(v, { children: [
      /* @__PURE__ */ n(S, { children: "Allocations" }),
      /* @__PURE__ */ i("p", { className: "text-sm text-muted-foreground", children: [
        /* @__PURE__ */ n("span", { className: "font-medium tabular-nums text-foreground", children: o }),
        " active",
        c > 0 && /* @__PURE__ */ i(x, { children: [
          ", ",
          /* @__PURE__ */ n("span", { className: "font-medium tabular-nums text-foreground", children: c }),
          " awaiting review"
        ] })
      ] })
    ] }),
    /* @__PURE__ */ n(D, { children: l === 0 ? /* @__PURE__ */ i("p", { className: "text-sm text-muted-foreground", children: [
      "Nothing ends before ",
      B(r),
      "."
    ] }) : /* @__PURE__ */ i(x, { children: [
      /* @__PURE__ */ i("p", { className: "mb-3 text-sm text-muted-foreground", children: [
        "Ending in the next ",
        m(r, "day")
      ] }),
      /* @__PURE__ */ n("ul", { className: "flex flex-col gap-3", children: u.map((p) => /* @__PURE__ */ n(Q, { allocation: p, withinDays: r }, p.id)) }),
      d > 0 && /* @__PURE__ */ i("p", { className: "mt-3 text-sm text-muted-foreground", children: [
        "and ",
        m(d, "more"),
        " in this window"
      ] })
    ] }) })
  ] });
}
const te = {
  id: "project_summary_plugin",
  version: "1.0.0",
  sdk: "^1.1"
};
function N(e, t, r) {
  function a(s) {
    return /* @__PURE__ */ n(e, { ...s, host: t });
  }
  return a.displayName = r, a;
}
function ne(e) {
  e.slots.add("object.detail.right", {
    id: "allocation-summary",
    models: ["ras.project"],
    component: N(Y, e, "ProjectAllocationSummary")
  }), e.routes.add({
    path: "settings",
    component: N(G, e, "ProjectSummarySettings")
  }), e.nav.addItem("Project summary", { label: "Settings", path: "settings" });
}
export {
  ne as default,
  te as manifest
};
