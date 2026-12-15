import { Button as e, Meter as t, Nothing as n, PageHeader as r, Panel as i, Table as a, TableBody as o, TableCell as s, TableHead as c, TableHeader as l, TableRow as u } from "@coldfront/ui";
import { useState as d } from "react";
import { Fragment as f, jsx as p, jsxs as m } from "react/jsx-runtime";
import { Link as h } from "@inertiajs/react";
// src/AccountCard.tsx
function g({ cluster: n, account: r, partition: a, qos: o, usedHours: s, hours: c }) {
	let [l, u] = d(!1), f = [
		`--account=${r}`,
		a && `--partition=${a}`,
		o && `--qos=${o}`
	].filter(Boolean);
	return /* @__PURE__ */ m(i, {
		title: "CPU time",
		children: [
			/* @__PURE__ */ m("p", {
				className: "mb-2 tabular-nums",
				children: [
					s.toLocaleString(),
					" of ",
					c.toLocaleString(),
					" hours used"
				]
			}),
			/* @__PURE__ */ p(t, {
				label: "CPU hours used",
				percent: s / c * 100
			}),
			/* @__PURE__ */ m("p", {
				className: "text-muted-foreground mt-4 mb-1",
				children: [
					"Submit jobs on ",
					n,
					" with"
				]
			}),
			/* @__PURE__ */ p("code", {
				className: "bg-muted block rounded-sm px-2 py-1.5 font-mono text-xs break-words",
				children: f.map((e) => /* @__PURE__ */ p("span", {
					className: "block",
					children: e
				}, e))
			}),
			/* @__PURE__ */ p(e, {
				size: "sm",
				variant: "outline",
				className: "mt-2",
				onClick: () => {
					navigator.clipboard.writeText(f.join(" ")).then(() => u(!0));
				},
				children: l ? "Copied" : "Copy options"
			})
		]
	});
}
// src/Clusters.tsx
function _({ clusters: t }) {
	return /* @__PURE__ */ m(f, { children: [
		/* @__PURE__ */ p(r, {
			title: "Clusters",
			context: "Slurm clusters and their partitions."
		}),
		t.length === 0 && /* @__PURE__ */ p(n, { children: "No cluster has been added to ColdFront." }),
		t.map((t) => /* @__PURE__ */ p(i, {
			title: t.name,
			action: /* @__PURE__ */ p(e, {
				size: "sm",
				variant: "outline",
				asChild: !0,
				children: /* @__PURE__ */ p(h, {
					href: `/allocations/create?type=slurm.cluster&resource=${t.id}`,
					children: "Request whole cluster"
				})
			}),
			children: /* @__PURE__ */ m(a, { children: [/* @__PURE__ */ p(l, { children: /* @__PURE__ */ m(u, { children: [
				/* @__PURE__ */ p(c, { children: "Partition" }),
				/* @__PURE__ */ p(c, {
					className: "text-right",
					children: "Nodes"
				}),
				/* @__PURE__ */ p(c, {
					className: "text-right",
					children: "Longest job"
				}),
				/* @__PURE__ */ p(c, {
					className: "text-right",
					children: "State"
				})
			] }) }), /* @__PURE__ */ p(o, { children: t.partitions.map((e) => /* @__PURE__ */ m(u, { children: [
				/* @__PURE__ */ p(s, {
					className: "font-mono",
					children: e.name
				}),
				/* @__PURE__ */ p(s, {
					className: "text-right tabular-nums",
					children: e.nodes
				}),
				/* @__PURE__ */ m(s, {
					className: "text-right tabular-nums",
					children: [e.max_hours, " hours"]
				}),
				/* @__PURE__ */ p(s, {
					className: "text-right",
					children: e.up ? "Up" : /* @__PURE__ */ p("span", {
						className: "text-destructive font-medium",
						children: "Down"
					})
				})
			] }, e.id)) })] })
		}, t.id))
	] });
}
// src/index.tsx
var v = {
	AccountCard: g,
	Clusters: _
};
export { v as default };
