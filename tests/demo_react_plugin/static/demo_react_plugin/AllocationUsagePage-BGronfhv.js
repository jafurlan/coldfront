import { jsxs as r, Fragment as l, jsx as a } from "react/jsx-runtime";
import { Card as i } from "@coldfront/ui";
function d({
  object: s,
  usage: e
}) {
  return /* @__PURE__ */ r(l, { children: [
    /* @__PURE__ */ r("h1", { className: "h3 mb-4", children: [
      "Demo usage for ",
      s.display
    ] }),
    /* @__PURE__ */ r(i, { header: "Usage", children: [
      /* @__PURE__ */ a("div", { className: "progress mb-3", style: { height: "1.5rem" }, children: /* @__PURE__ */ r(
        "div",
        {
          className: "progress-bar",
          role: "progressbar",
          style: { width: `${e.percent_used}%` },
          "aria-valuenow": e.percent_used,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          children: [
            e.percent_used,
            "%"
          ]
        }
      ) }),
      /* @__PURE__ */ a("p", { className: "text-secondary mb-0", children: e.note })
    ] })
  ] });
}
export {
  d as default
};
