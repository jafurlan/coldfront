import { Meter as e, PageHeader as t, Panel as n, Table as r, TableBody as i, TableCell as a, TableHead as o, TableHeader as s, TableRow as c } from "@coldfront/ui";
import { Fragment as l, jsx as u, jsxs as d } from "react/jsx-runtime";
// src/SpaceCard.tsx
function f({ systems: t }) {
	return /* @__PURE__ */ u(n, {
		title: "Space promised",
		children: /* @__PURE__ */ u("ul", {
			className: "grid gap-4",
			children: t.map((t) => /* @__PURE__ */ d("li", { children: [/* @__PURE__ */ d("p", {
				className: "mb-1.5 flex flex-wrap justify-between gap-x-3",
				children: [/* @__PURE__ */ u("span", {
					className: "font-medium",
					children: t.name
				}), /* @__PURE__ */ d("span", {
					className: "text-muted-foreground tabular-nums",
					children: [
						t.promised,
						" of ",
						t.capacity
					]
				})]
			}), /* @__PURE__ */ u(e, {
				label: `Space promised on ${t.name}`,
				percent: t.percent
			})] }, t.id))
		})
	});
}
// src/Systems.tsx
function p({ systems: f }) {
	return /* @__PURE__ */ d(l, { children: [/* @__PURE__ */ u(t, {
		title: "Storage systems",
		context: "Space promised to approved and active allocations."
	}), /* @__PURE__ */ u(n, {
		flush: !0,
		children: /* @__PURE__ */ d(r, { children: [/* @__PURE__ */ u(s, { children: /* @__PURE__ */ d(c, { children: [
			/* @__PURE__ */ u(o, {
				className: "px-4",
				children: "Name"
			}),
			/* @__PURE__ */ u(o, { children: "Path" }),
			/* @__PURE__ */ u(o, { children: "Promised" })
		] }) }), /* @__PURE__ */ u(i, { children: f.map((t) => /* @__PURE__ */ d(c, { children: [
			/* @__PURE__ */ u(a, {
				className: "px-4 font-medium",
				children: t.name
			}),
			/* @__PURE__ */ u(a, {
				className: "font-mono",
				children: t.root_path
			}),
			/* @__PURE__ */ d(a, {
				className: "pr-4",
				children: [/* @__PURE__ */ d("p", {
					className: "mb-1 tabular-nums",
					children: [
						t.promised,
						" of ",
						t.capacity
					]
				}), /* @__PURE__ */ u(e, {
					label: `Space promised on ${t.name}`,
					percent: t.percent
				})]
			})
		] }, t.id)) })] })
	})] });
}
// src/UsageCard.tsx
function m({ path: t, used: r, limit: i, percent: a }) {
	return /* @__PURE__ */ d(n, {
		title: "Storage usage",
		children: [
			/* @__PURE__ */ d("p", {
				className: "mb-2 tabular-nums",
				children: [
					r,
					" of ",
					i,
					" used"
				]
			}),
			/* @__PURE__ */ u(e, {
				label: "Storage used",
				percent: a
			}),
			/* @__PURE__ */ u("p", {
				className: "text-muted-foreground mt-3 font-mono text-xs break-words",
				children: t
			})
		]
	});
}
// src/index.tsx
var h = {
	SpaceCard: f,
	Systems: p,
	UsageCard: m
};
export { h as default };
