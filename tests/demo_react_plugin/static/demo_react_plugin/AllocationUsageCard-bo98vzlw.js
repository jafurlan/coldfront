import { jsxs as t, jsx as e } from "react/jsx-runtime";
import { useState as n } from "react";
import { Card as o, Badge as c, Button as m } from "@coldfront/ui";
function p({
  allocation: d,
  widget_count: r,
  percent_used: a
}) {
  const [s, l] = n(!1);
  return /* @__PURE__ */ t(o, { header: "Demo Plugin Usage", children: [
    /* @__PURE__ */ t("p", { className: "mb-3 flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ e(c, { value: `${a}%`, color: "info" }),
      /* @__PURE__ */ t("span", { children: [
        "of ",
        d,
        " used."
      ] })
    ] }),
    /* @__PURE__ */ t("div", { className: "border-primary/40 mb-3 grid grid-cols-2 gap-3 rounded-lg border-2 border-dashed p-3", children: [
      /* @__PURE__ */ e("span", { className: "text-muted-foreground text-xs tracking-widest uppercase", children: "Widgets" }),
      /* @__PURE__ */ e("span", { className: "text-right font-mono text-lg tabular-nums", children: r })
    ] }),
    /* @__PURE__ */ t(
      m,
      {
        variant: "outline",
        size: "sm",
        onClick: () => l((i) => !i),
        children: [
          s ? "Hide" : "Show",
          " details"
        ]
      }
    ),
    s ? /* @__PURE__ */ t("dl", { className: "mt-3 grid grid-cols-2 gap-y-1 text-sm", children: [
      /* @__PURE__ */ e("dt", { className: "text-muted-foreground", children: "Allocation" }),
      /* @__PURE__ */ e("dd", { className: "text-right", children: d }),
      /* @__PURE__ */ e("dt", { className: "text-muted-foreground", children: "Widgets installed" }),
      /* @__PURE__ */ e("dd", { className: "text-right", children: r })
    ] }) : null
  ] });
}
export {
  p as default
};
