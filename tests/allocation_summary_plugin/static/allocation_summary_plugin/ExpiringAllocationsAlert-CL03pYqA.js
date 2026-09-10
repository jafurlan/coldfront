import { jsxs as e, jsx as i } from "react/jsx-runtime";
import { Link as a } from "@inertiajs/react";
import { Alert as l, AlertTitle as s, AlertDescription as o, Button as d } from "@coldfront/ui";
import { f as c } from "./types-DG4JPsGn.js";
function u({
  count: r,
  deadline: n,
  url: t
}) {
  return /* @__PURE__ */ e(
    l,
    {
      className: "border-warning/40 bg-warning/5 mb-4 flex items-center justify-between gap-4",
      children: [
        /* @__PURE__ */ e("div", { className: "flex items-center gap-2.5", children: [
          /* @__PURE__ */ i(
            "span",
            {
              style: { backgroundColor: "var(--warning)" },
              className: "size-2 shrink-0 rounded-full",
              "aria-hidden": "true"
            }
          ),
          /* @__PURE__ */ e("div", { children: [
            /* @__PURE__ */ e(s, { children: [
              r === 1 ? "1 allocation ends" : `${r} allocations end`,
              " by",
              " ",
              c(n)
            ] }),
            /* @__PURE__ */ e(o, { children: [
              "Renew or extend ",
              r === 1 ? "it" : "them",
              " before access ends."
            ] })
          ] })
        ] }),
        /* @__PURE__ */ i(d, { variant: "outline", size: "sm", asChild: !0, children: /* @__PURE__ */ i(a, { href: t, children: "Review allocations" }) })
      ]
    }
  );
}
export {
  u as default
};
