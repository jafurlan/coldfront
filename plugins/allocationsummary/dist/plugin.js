import { Panel as e, StatusBadge as t, cn as n } from "@coldfront/ui";
import { jsx as r, jsxs as i } from "react/jsx-runtime";
// src/Summary.tsx
var a = {
	requested: "bg-info",
	approved: "bg-primary",
	active: "bg-success",
	denied: "bg-destructive",
	revoked: "bg-muted-foreground",
	expired: "bg-muted-foreground/50"
};
function o({ counts: o }) {
	return o.length === 0 ? /* @__PURE__ */ r(e, {
		title: "Allocation summary",
		children: /* @__PURE__ */ r("p", {
			className: "text-muted-foreground",
			children: "There is nothing to count yet."
		})
	}) : /* @__PURE__ */ i(e, {
		title: "Allocation summary",
		children: [/* @__PURE__ */ r("div", {
			className: "mb-3 flex h-2 gap-0.5 overflow-hidden rounded-full",
			"aria-hidden": "true",
			children: o.map(({ status: e, count: t }) => /* @__PURE__ */ r("div", {
				className: n("min-w-1", a[e]),
				style: { flexGrow: t }
			}, e))
		}), /* @__PURE__ */ r("ul", {
			className: "grid gap-1.5",
			children: o.map(({ status: e, count: n }) => /* @__PURE__ */ i("li", {
				className: "flex items-center justify-between",
				children: [/* @__PURE__ */ r(t, { status: e }), /* @__PURE__ */ r("span", {
					className: "tabular-nums",
					children: n
				})]
			}, e))
		})]
	});
}
// src/index.tsx
var s = { Summary: o };
export { s as default };
