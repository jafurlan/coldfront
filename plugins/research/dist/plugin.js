import { Button as e, ConfirmButton as t, DynamicFields as n, Input as r, Notice as i, PageHeader as a, Pagination as o, Panel as s } from "@coldfront/ui";
import { Form as c, Link as l, router as u } from "@inertiajs/react";
import { useState as d } from "react";
import { Fragment as f, jsx as p, jsxs as m } from "react/jsx-runtime";
// src/Work.tsx
function h({ work: e }) {
	return /* @__PURE__ */ m("div", {
		className: "min-w-0",
		children: [/* @__PURE__ */ p("p", {
			className: "font-medium text-pretty",
			children: e.url ? /* @__PURE__ */ p("a", {
				href: e.url,
				target: "_blank",
				rel: "noreferrer",
				className: "text-primary hover:underline",
				children: e.title
			}) : e.title
		}), /* @__PURE__ */ p("p", {
			className: "text-muted-foreground",
			children: e.details
		})]
	});
}
// src/Add.tsx
function g({ title: t, project: o, path: g, source: _, q: v, results: y, failed: b, fields: x }) {
	let [S, C] = d();
	return /* @__PURE__ */ m("div", {
		className: "max-w-2xl",
		children: [
			/* @__PURE__ */ p(a, {
				title: t,
				context: /* @__PURE__ */ p(l, {
					href: `/projects/${o.id}`,
					className: "text-primary hover:underline",
					children: o.name
				})
			}),
			/* @__PURE__ */ m(s, {
				title: `Search ${_}`,
				children: [
					/* @__PURE__ */ p(c, {
						action: `${g}/create`,
						method: "get",
						className: "flex gap-2",
						children: ({ processing: t }) => /* @__PURE__ */ m(f, { children: [/* @__PURE__ */ p(r, {
							type: "search",
							name: "q",
							"aria-label": `Search ${_}`,
							placeholder: _ === "Crossref" ? "Title, author or DOI" : "Keywords or award number",
							defaultValue: v
						}), /* @__PURE__ */ p(e, {
							type: "submit",
							variant: "outline",
							disabled: t,
							children: t ? "Searching" : "Search"
						})] })
					}),
					b && /* @__PURE__ */ p("div", {
						className: "mt-4",
						children: /* @__PURE__ */ p(i, {
							tone: "warning",
							title: `${_} didn't answer`,
							message: "Try again in a moment, or enter the details below."
						})
					}),
					v && !b && y.length === 0 && /* @__PURE__ */ m("p", {
						className: "text-muted-foreground mt-4",
						children: [_, " has nothing that matches."]
					}),
					y.length > 0 && /* @__PURE__ */ p("ul", {
						className: "mt-4 grid gap-3",
						children: y.map((t) => /* @__PURE__ */ m("li", {
							className: "flex items-start justify-between gap-4",
							children: [/* @__PURE__ */ p(h, { work: t }), /* @__PURE__ */ p(e, {
								size: "sm",
								variant: "outline",
								"aria-label": `Add ${t.title}`,
								disabled: t.added || S !== void 0,
								onClick: () => u.post(`${g}/import`, { key: t.key }, {
									preserveScroll: !0,
									preserveState: !0,
									onStart: () => C(t.key),
									onFinish: () => C(void 0)
								}),
								children: t.added ? "Added" : S === t.key ? "Adding" : "Add"
							})]
						}, t.key))
					})
				]
			}),
			/* @__PURE__ */ p(s, {
				title: "Enter it by hand",
				children: /* @__PURE__ */ p(c, {
					action: g,
					method: "post",
					className: "grid gap-4",
					children: ({ processing: r }) => /* @__PURE__ */ m(f, { children: [/* @__PURE__ */ p(n, {
						prefix: "values",
						fields: x
					}), /* @__PURE__ */ p(e, {
						type: "submit",
						className: "justify-self-start",
						disabled: r,
						children: t
					})] })
				})
			})
		]
	});
}
// src/All.tsx
function _({ title: e, works: t }) {
	return /* @__PURE__ */ m(f, { children: [
		/* @__PURE__ */ p(a, {
			title: e,
			context: "From every project that you can see. Owners add them on the project."
		}),
		/* @__PURE__ */ p(s, {
			flush: !0,
			children: t.data.length === 0 ? /* @__PURE__ */ p("p", {
				className: "text-muted-foreground px-4 py-6 text-center",
				children: "Nothing is listed yet."
			}) : /* @__PURE__ */ p("ul", {
				className: "divide-y",
				children: t.data.map((e) => /* @__PURE__ */ m("li", {
					className: "grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_16rem]",
					children: [/* @__PURE__ */ p(h, { work: e }), /* @__PURE__ */ p("ul", { children: e.projects.map((e) => /* @__PURE__ */ p("li", { children: /* @__PURE__ */ p(l, {
						href: `/projects/${e.id}`,
						className: "text-primary hover:underline",
						children: e.name
					}) }, e.id)) })]
				}, e.id))
			})
		}),
		/* @__PURE__ */ p(o, { links: t.links })
	] });
}
// src/Works.tsx
function v({ title: n, empty: r, works: i, canEdit: a, path: o }) {
	return /* @__PURE__ */ p(s, {
		title: n,
		action: a && /* @__PURE__ */ p(e, {
			size: "sm",
			variant: "outline",
			asChild: !0,
			children: /* @__PURE__ */ p(l, {
				href: `${o}/create`,
				children: "Add"
			})
		}),
		children: i.length === 0 ? /* @__PURE__ */ p("p", {
			className: "text-muted-foreground",
			children: r
		}) : /* @__PURE__ */ p("ul", {
			className: "grid gap-3",
			children: i.map((e) => /* @__PURE__ */ m("li", {
				className: "flex items-start justify-between gap-4",
				children: [/* @__PURE__ */ p(h, { work: e }), a && /* @__PURE__ */ p(t, {
					size: "sm",
					label: "Remove",
					confirm: "Confirm removal",
					onConfirm: () => u.delete(`${o}/${e.id}`, { preserveScroll: !0 })
				})]
			}, e.id))
		})
	});
}
// src/index.tsx
var y = {
	Add: g,
	All: _,
	Works: v
};
export { y as default };
