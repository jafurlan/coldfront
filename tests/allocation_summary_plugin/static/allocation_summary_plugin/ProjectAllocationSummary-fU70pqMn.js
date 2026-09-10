import { jsxs as o, jsx as e } from "react/jsx-runtime";
import { Link as a } from "@inertiajs/react";
import { Card as i, statusColor as d } from "@coldfront/ui";
import { f as m } from "./types-DG4JPsGn.js";
function u({ status: r }) {
  const l = d(r.color);
  return /* @__PURE__ */ e("li", { children: /* @__PURE__ */ o(
    a,
    {
      href: r.url,
      className: "hover:bg-muted/60 -mx-2 flex items-center gap-2 rounded-sm px-2 py-1 transition-colors",
      children: [
        /* @__PURE__ */ e(
          "span",
          {
            style: l ? { backgroundColor: l } : void 0,
            className: "size-1.5 shrink-0 rounded-full",
            "aria-hidden": "true"
          }
        ),
        /* @__PURE__ */ e("span", { className: "truncate", children: r.label }),
        /* @__PURE__ */ e("span", { className: "ml-auto tabular-nums", children: r.count })
      ]
    }
  ) });
}
function N({
  total: r,
  statuses: l,
  expiring: n,
  all_url: c,
  config_url: s
}) {
  return /* @__PURE__ */ o(
    i,
    {
      header: "Allocation status",
      footer: /* @__PURE__ */ o("div", { className: "flex items-baseline justify-between gap-3", children: [
        r > 0 ? /* @__PURE__ */ o(
          a,
          {
            href: c,
            className: "hover:text-foreground transition-colors",
            children: [
              "All ",
              r,
              " allocation",
              r === 1 ? "" : "s"
            ]
          }
        ) : /* @__PURE__ */ e("span", {}),
        s ? (
          // Named for what it opens. The window below comes from a setting, and a reader who
          // wonders why it is 30 days should not have to go looking for the page that says so.
          /* @__PURE__ */ e(
            a,
            {
              href: s,
              className: "hover:text-foreground transition-colors",
              children: "Configure"
            }
          )
        ) : null
      ] }),
      children: [
        l.length > 0 ? /* @__PURE__ */ e("ul", { children: l.map((t) => /* @__PURE__ */ e(u, { status: t }, t.value)) }) : /* @__PURE__ */ e("p", { className: "text-muted-foreground", children: r > 0 ? "Every allocation on this project is closed." : "No allocations on this project yet." }),
        n.count > 0 ? (
          // Same row, amber mark. Amber already means "time running out" everywhere else in
          // ColdFront, so the mark carries the meaning and the text stays in ordinary ink --
          // `--warning-foreground` is ink for an amber ground, and would vanish on this one in
          // dark mode. The urgency belongs to the banner at the top of the page; this is the
          // calm reference.
          /* @__PURE__ */ o(
            a,
            {
              href: n.url,
              className: "hover:bg-muted/60 border-border -mx-2 mt-1 flex items-center gap-2 border-t px-2 pt-2 pb-1 transition-colors",
              children: [
                /* @__PURE__ */ e(
                  "span",
                  {
                    style: { backgroundColor: "var(--warning)" },
                    className: "size-1.5 shrink-0 rounded-full",
                    "aria-hidden": "true"
                  }
                ),
                /* @__PURE__ */ o("span", { className: "truncate", children: [
                  "Ending by ",
                  m(n.deadline)
                ] }),
                /* @__PURE__ */ e("span", { className: "ml-auto tabular-nums", children: n.count })
              ]
            }
          )
        ) : null
      ]
    }
  );
}
export {
  N as default
};
