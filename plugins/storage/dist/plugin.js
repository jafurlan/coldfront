import { Button as e, Meter as t, PageHeader as n, Panel as r, Table as i, TableBody as a, TableCell as o, TableHead as s, TableHeader as c, TableRow as l } from "@coldfront/ui";
import { Fragment as u, jsx as d, jsxs as f } from "react/jsx-runtime";
import { useState as p } from "react";
// src/Systems.tsx
function m({ systems: e }) {
	return /* @__PURE__ */ f(u, { children: [/* @__PURE__ */ d(n, {
		title: "Storage systems",
		context: "Space promised to approved and active allocations."
	}), /* @__PURE__ */ d(r, {
		flush: !0,
		children: /* @__PURE__ */ f(i, { children: [/* @__PURE__ */ d(c, { children: /* @__PURE__ */ f(l, { children: [
			/* @__PURE__ */ d(s, {
				className: "px-4",
				children: "Name"
			}),
			/* @__PURE__ */ d(s, { children: "Path" }),
			/* @__PURE__ */ d(s, { children: "Promised" })
		] }) }), /* @__PURE__ */ d(a, { children: e.map((e) => /* @__PURE__ */ f(l, { children: [
			/* @__PURE__ */ d(o, {
				className: "px-4 font-medium",
				children: e.name
			}),
			/* @__PURE__ */ d(o, {
				className: "font-mono",
				children: e.root_path
			}),
			/* @__PURE__ */ f(o, {
				className: "pr-4",
				children: [/* @__PURE__ */ f("p", {
					className: "mb-1 tabular-nums",
					children: [
						e.promised,
						" of ",
						e.capacity
					]
				}), /* @__PURE__ */ d(t, {
					label: `Space promised on ${e.name}`,
					percent: e.percent
				})]
			})
		] }, e.id)) })] })
	})] });
}
// src/UsageCard.tsx
function h({ path: n, used: i, limit: a, percent: o }) {
	let [s, c] = p(!1);
	return /* @__PURE__ */ f(r, {
		title: "Storage usage",
		children: [
			/* @__PURE__ */ f("p", {
				className: "mb-2 tabular-nums",
				children: [
					i,
					" of ",
					a,
					" used"
				]
			}),
			/* @__PURE__ */ d(t, {
				label: "Storage used",
				percent: o
			}),
			/* @__PURE__ */ d("div", {
				className: "mt-3",
				children: s ? /* @__PURE__ */ d("p", {
					className: "font-mono text-xs",
					children: n
				}) : /* @__PURE__ */ d(e, {
					size: "sm",
					variant: "outline",
					onClick: () => c(!0),
					children: "Show path"
				})
			})
		]
	});
}
// src/index.tsx
var g = {
	Systems: m,
	UsageCard: h
};
export { g as default };
