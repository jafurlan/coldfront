import { Button as e, ConfirmButton as t, DynamicFields as n, FieldGroup as r, InputGroup as i, InputGroupAddon as a, InputGroupButton as o, InputGroupInput as s, Item as c, ItemActions as l, ItemContent as u, ItemDescription as d, ItemGroup as f, ItemTitle as p, Nothing as m, Notice as h, PageHeader as g, Pagination as _, Panel as v, Tabs as y, TabsContent as b, TabsList as x, TabsTrigger as S } from "@coldfront/ui";
import { Form as C, Link as w, router as T } from "@inertiajs/react";
import { useState as E } from "react";
import { Fragment as D, jsx as O, jsxs as k } from "react/jsx-runtime";
// src/Work.tsx
function A({ work: e, children: t }) {
	return /* @__PURE__ */ k(c, {
		role: "listitem",
		size: "sm",
		className: "items-start rounded-none border-0 border-b-border border-b px-0",
		children: [/* @__PURE__ */ k(u, {
			className: "min-w-0 basis-64",
			children: [/* @__PURE__ */ O(p, {
				className: "text-pretty",
				children: e.url ? /* @__PURE__ */ O("a", {
					href: e.url,
					target: "_blank",
					rel: "noreferrer",
					className: "text-primary hover:underline",
					children: e.title
				}) : e.title
			}), /* @__PURE__ */ O(d, { children: e.details })]
		}), t && /* @__PURE__ */ O(l, { children: t })]
	});
}
// src/Add.tsx
function j({ title: t, project: c, path: l, source: u, q: d, results: p, failed: _, fields: v }) {
	let [w, D] = E();
	return /* @__PURE__ */ k("div", {
		className: "max-w-2xl",
		children: [/* @__PURE__ */ O(g, {
			title: t,
			trail: [{
				label: "Projects",
				href: "/projects"
			}, {
				label: c.name,
				href: `/projects/${c.id}`
			}]
		}), /* @__PURE__ */ k(y, {
			defaultValue: "search",
			children: [
				/* @__PURE__ */ k(x, { children: [/* @__PURE__ */ k(S, {
					value: "search",
					children: ["Search ", u]
				}), /* @__PURE__ */ O(S, {
					value: "manual",
					children: "Enter by hand"
				})] }),
				/* @__PURE__ */ k(b, {
					value: "search",
					className: "pt-4",
					children: [
						/* @__PURE__ */ O(C, {
							action: `${l}/create`,
							method: "get",
							children: ({ processing: e }) => /* @__PURE__ */ k(i, { children: [/* @__PURE__ */ O(s, {
								type: "search",
								name: "q",
								"aria-label": `Search ${u}`,
								placeholder: u === "Crossref" ? "Title, author or DOI" : "Keywords or award number",
								defaultValue: d
							}), /* @__PURE__ */ O(a, {
								align: "inline-end",
								children: /* @__PURE__ */ O(o, {
									type: "submit",
									variant: "secondary",
									disabled: e,
									children: e ? "Searching" : "Search"
								})
							})] })
						}),
						_ && /* @__PURE__ */ O("div", {
							className: "mt-4",
							children: /* @__PURE__ */ O(h, {
								tone: "warning",
								title: `${u} didn't answer`,
								message: "Try again in a moment, or enter the details by hand."
							})
						}),
						d && !_ && p.length === 0 && /* @__PURE__ */ O("div", {
							className: "mt-4",
							children: /* @__PURE__ */ k(m, { children: [u, " has nothing that matches. Try fewer words, or enter it by hand."] })
						}),
						/* @__PURE__ */ O(f, {
							className: "mt-2",
							children: p.map((t) => /* @__PURE__ */ O(A, {
								work: t,
								children: /* @__PURE__ */ O(e, {
									size: "sm",
									variant: "outline",
									"aria-label": `${t.added ? "Added" : "Add"} ${t.title}`,
									disabled: t.added || w !== void 0,
									onClick: () => T.post(`${l}/import`, { key: t.key }, {
										preserveScroll: !0,
										preserveState: !0,
										onStart: () => D(t.key),
										onFinish: () => D(void 0)
									}),
									children: t.added ? "Added" : w === t.key ? "Adding" : "Add"
								})
							}, t.key))
						})
					]
				}),
				/* @__PURE__ */ O(b, {
					value: "manual",
					className: "pt-4",
					children: /* @__PURE__ */ O(C, {
						action: l,
						method: "post",
						children: ({ processing: i }) => /* @__PURE__ */ k(r, {
							className: "gap-5",
							children: [/* @__PURE__ */ O(n, {
								prefix: "values",
								fields: v
							}), /* @__PURE__ */ O(e, {
								type: "submit",
								className: "self-start",
								disabled: i,
								children: t
							})]
						})
					})
				})
			]
		})]
	});
}
// src/All.tsx
function M({ title: e, works: t }) {
	return /* @__PURE__ */ k(D, { children: [
		/* @__PURE__ */ O(g, {
			title: e,
			context: "From every project that you can see. Owners add them on the project."
		}),
		t.data.length === 0 ? /* @__PURE__ */ O(m, { children: "Nothing is listed yet. Open a project that you own to add something." }) : /* @__PURE__ */ O(f, {
			className: "border-t",
			children: t.data.map((e) => /* @__PURE__ */ O(A, {
				work: e,
				children: /* @__PURE__ */ O("ul", {
					className: "w-56",
					children: e.projects.map((e) => /* @__PURE__ */ O("li", { children: /* @__PURE__ */ O(w, {
						href: `/projects/${e.id}`,
						className: "text-primary hover:underline",
						children: e.name
					}) }, e.id))
				})
			}, e.id))
		}),
		/* @__PURE__ */ O(_, { links: t.links })
	] });
}
// src/Works.tsx
function N({ title: n, empty: r, works: i, canEdit: a, path: o }) {
	return /* @__PURE__ */ O(v, {
		title: n,
		action: a && /* @__PURE__ */ O(e, {
			size: "sm",
			variant: "outline",
			asChild: !0,
			children: /* @__PURE__ */ O(w, {
				href: `${o}/create`,
				children: "Add"
			})
		}),
		children: i.length === 0 ? /* @__PURE__ */ O(m, { children: r }) : /* @__PURE__ */ O(f, {
			className: "border-t",
			children: i.map((e) => /* @__PURE__ */ O(A, {
				work: e,
				children: a && /* @__PURE__ */ O(t, {
					size: "sm",
					variant: "ghost",
					label: "Remove",
					question: "Remove it from this project?",
					consequence: `“${e.title}” stays on the other projects that list it.`,
					onConfirm: () => T.delete(`${o}/${e.id}`, { preserveScroll: !0 })
				})
			}, e.id))
		})
	});
}
// src/index.tsx
var P = {
	Add: j,
	All: M,
	Works: N
};
export { P as default };
