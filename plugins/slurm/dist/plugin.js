import { Button as e, Meter as t, PageHeader as n, Panel as r, Table as i, TableBody as a, TableCell as o, TableHead as s, TableHeader as c, TableRow as l } from "@coldfront/ui";
import { useState as u } from "react";
import { Fragment as d, jsx as f, jsxs as p } from "react/jsx-runtime";
import { Link as m } from "@inertiajs/react";
// src/AccountCard.tsx
function h({ cluster: n, account: i, partition: a, qos: o, usedHours: s, hours: c }) {
	let [l, d] = u(!1), m = [
		`--account=${i}`,
		a && `--partition=${a}`,
		o && `--qos=${o}`
	].filter(Boolean).join(" ");
	return /* @__PURE__ */ p(r, {
		title: "CPU time",
		children: [
			/* @__PURE__ */ p("p", {
				className: "mb-2 tabular-nums",
				children: [
					s.toLocaleString(),
					" of ",
					c.toLocaleString(),
					" hours used"
				]
			}),
			/* @__PURE__ */ f(t, {
				label: "CPU hours used",
				percent: s / c * 100
			}),
			/* @__PURE__ */ p("p", {
				className: "text-muted-foreground mt-4 mb-1",
				children: [
					"Submit jobs on ",
					n,
					" with"
				]
			}),
			/* @__PURE__ */ f("code", {
				className: "bg-muted block rounded-sm px-2 py-1.5 font-mono text-xs break-words",
				children: m
			}),
			/* @__PURE__ */ f(e, {
				size: "sm",
				variant: "outline",
				className: "mt-2",
				onClick: () => {
					navigator.clipboard.writeText(m).then(() => d(!0));
				},
				children: l ? "Copied" : "Copy options"
			})
		]
	});
}
// src/Clusters.tsx
function g({ clusters: t }) {
	return /* @__PURE__ */ p(d, { children: [
		/* @__PURE__ */ f(n, {
			title: "Clusters",
			context: "Slurm clusters and their partitions."
		}),
		(t ?? []).length === 0 && /* @__PURE__ */ f("p", {
			className: "text-muted-foreground",
			children: "No cluster has been added to ColdFront."
		}),
		(t ?? []).map((t) => /* @__PURE__ */ f(r, {
			title: t.name,
			flush: !0,
			action: /* @__PURE__ */ f(e, {
				size: "sm",
				variant: "outline",
				asChild: !0,
				children: /* @__PURE__ */ f(m, {
					href: `/allocations/create?type=slurm.cluster&resource=${t.id}`,
					children: "Request whole cluster"
				})
			}),
			children: /* @__PURE__ */ p(i, { children: [/* @__PURE__ */ f(c, { children: /* @__PURE__ */ p(l, { children: [
				/* @__PURE__ */ f(s, {
					className: "px-4",
					children: "Partition"
				}),
				/* @__PURE__ */ f(s, {
					className: "text-right",
					children: "Nodes"
				}),
				/* @__PURE__ */ f(s, {
					className: "text-right",
					children: "Longest job"
				}),
				/* @__PURE__ */ f(s, {
					className: "pr-4 text-right",
					children: "State"
				})
			] }) }), /* @__PURE__ */ f(a, { children: (t.partitions ?? []).map((e) => /* @__PURE__ */ p(l, { children: [
				/* @__PURE__ */ f(o, {
					className: "px-4 font-mono",
					children: e.name
				}),
				/* @__PURE__ */ f(o, {
					className: "text-right tabular-nums",
					children: e.nodes
				}),
				/* @__PURE__ */ p(o, {
					className: "text-right tabular-nums",
					children: [e.max_hours, " hours"]
				}),
				/* @__PURE__ */ f(o, {
					className: "pr-4 text-right",
					children: e.up ? "Up" : /* @__PURE__ */ f("span", {
						className: "text-destructive font-medium",
						children: "Down"
					})
				})
			] }, e.id)) })] })
		}, t.id))
	] });
}
// src/index.tsx
var _ = {
	AccountCard: h,
	Clusters: g
};
export { _ as default };
