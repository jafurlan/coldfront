import { PageHeader as e, Pagination as t, Panel as n, Table as r, TableBody as i, TableCell as a, TableHead as o, TableHeader as s, TableRow as c } from "@coldfront/ui";
import { Link as l } from "@inertiajs/react";
import { Fragment as u, jsx as d, jsxs as f } from "react/jsx-runtime";
// src/ChargesCard.tsx
function p({ soFar: e, last: t }) {
	return /* @__PURE__ */ d(n, {
		title: "Charges",
		children: /* @__PURE__ */ f("dl", {
			className: "grid gap-1.5",
			children: [/* @__PURE__ */ f("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ d("dt", { children: "This month so far" }), /* @__PURE__ */ d("dd", {
					className: "font-semibold tabular-nums",
					children: e
				})]
			}), t && /* @__PURE__ */ f("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ d("dt", { children: /* @__PURE__ */ d(l, {
					href: t.url,
					className: "text-primary hover:underline",
					children: t.month
				}) }), /* @__PURE__ */ d("dd", {
					className: "tabular-nums",
					children: t.total
				})]
			})]
		})
	});
}
// src/Statement.tsx
function m({ statement: t, projectId: p, costCenters: m }) {
	return /* @__PURE__ */ f(u, { children: [
		/* @__PURE__ */ d(e, {
			title: `Statement for ${t.month}`,
			context: /* @__PURE__ */ d(l, {
				href: `/projects/${p}`,
				className: "text-primary hover:underline",
				children: t.project
			})
		}),
		m.map((e) => /* @__PURE__ */ d(n, {
			title: e.name ? `Cost center ${e.name}` : "No cost center",
			flush: !0,
			children: /* @__PURE__ */ f(r, {
				className: "sm:table-fixed",
				children: [/* @__PURE__ */ d(s, { children: /* @__PURE__ */ f(c, { children: [
					/* @__PURE__ */ d(o, {
						className: "px-4",
						children: "Resource"
					}),
					/* @__PURE__ */ d(o, { children: "Used" }),
					/* @__PURE__ */ d(o, { children: "Rate" }),
					/* @__PURE__ */ d(o, {
						className: "px-4 text-right",
						children: "Amount"
					})
				] }) }), /* @__PURE__ */ f(i, { children: [e.lines.map((e) => /* @__PURE__ */ f(c, { children: [
					/* @__PURE__ */ d(a, {
						className: "px-4",
						children: /* @__PURE__ */ d(l, {
							href: `/allocations/${e.allocation_id}`,
							className: "text-primary font-medium hover:underline",
							children: e.resource
						})
					}),
					/* @__PURE__ */ d(a, {
						className: "tabular-nums",
						children: e.quantity
					}),
					/* @__PURE__ */ d(a, {
						className: "tabular-nums",
						children: e.price
					}),
					/* @__PURE__ */ d(a, {
						className: "px-4 text-right tabular-nums",
						children: e.amount
					})
				] }, e.id)), /* @__PURE__ */ f(c, { children: [/* @__PURE__ */ d(a, {
					colSpan: 3,
					className: "px-4",
					children: "Subtotal"
				}), /* @__PURE__ */ d(a, {
					className: "px-4 text-right font-medium tabular-nums",
					children: e.total
				})] })] })]
			})
		}, e.name)),
		/* @__PURE__ */ f("p", {
			className: "flex justify-between px-4 text-base font-semibold",
			children: ["Total ", /* @__PURE__ */ d("span", {
				className: "tabular-nums",
				children: t.total
			})]
		})
	] });
}
// src/Statements.tsx
function h({ month: p, current: m, statements: h }) {
	return /* @__PURE__ */ f(u, { children: [
		/* @__PURE__ */ d(e, {
			title: "Statements",
			context: "Statements for a month are issued on the first day of the next one."
		}),
		m.length > 0 && /* @__PURE__ */ d(n, {
			title: `${p} so far`,
			flush: !0,
			children: /* @__PURE__ */ d("ul", {
				className: "divide-y",
				children: m.map((e) => /* @__PURE__ */ f("li", {
					className: "flex justify-between gap-4 px-4 py-2.5",
					children: [/* @__PURE__ */ d(l, {
						href: `/projects/${e.id}`,
						className: "text-primary hover:underline",
						children: e.name
					}), /* @__PURE__ */ d("span", {
						className: "tabular-nums",
						children: e.amount
					})]
				}, e.id))
			})
		}),
		/* @__PURE__ */ d(n, {
			title: "Issued",
			flush: !0,
			children: h.data.length === 0 ? /* @__PURE__ */ d("p", {
				className: "text-muted-foreground px-4 py-6 text-center",
				children: "There are no statements for projects you own."
			}) : /* @__PURE__ */ f(r, { children: [/* @__PURE__ */ d(s, { children: /* @__PURE__ */ f(c, { children: [
				/* @__PURE__ */ d(o, {
					className: "px-4",
					children: "Month"
				}),
				/* @__PURE__ */ d(o, { children: "Project" }),
				/* @__PURE__ */ d(o, {
					className: "px-4 text-right",
					children: "Total"
				})
			] }) }), /* @__PURE__ */ d(i, { children: h.data.map((e) => /* @__PURE__ */ f(c, { children: [
				/* @__PURE__ */ d(a, {
					className: "px-4",
					children: /* @__PURE__ */ d(l, {
						href: `/billing/statements/${e.id}`,
						className: "text-primary font-medium hover:underline",
						children: e.month
					})
				}),
				/* @__PURE__ */ d(a, { children: e.project }),
				/* @__PURE__ */ d(a, {
					className: "px-4 text-right tabular-nums",
					children: e.total
				})
			] }, e.id)) })] })
		}),
		/* @__PURE__ */ d(t, { links: h.links })
	] });
}
// src/index.tsx
var g = {
	ChargesCard: p,
	Statement: m,
	Statements: h
};
export { g as default };
