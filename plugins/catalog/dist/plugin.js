import { Form as e, Link as t, router as n } from "@inertiajs/react";
import { Button as r, CheckField as i, ConfirmButton as a, Field as o, FormDialog as s, Input as c, NewField as l, Nothing as u, PageHeader as d, Panel as f, Table as p, TableBody as m, TableCell as h, TableHead as g, TableHeader as _, TableRow as v, fieldType as y } from "@coldfront/ui";
import { Fragment as b, jsx as x, jsxs as S } from "react/jsx-runtime";
// src/Catalog.tsx
function C({ resource: e }) {
	return /* @__PURE__ */ S(b, { children: [/* @__PURE__ */ x(o, {
		name: "name",
		label: "Name",
		required: !0,
		children: (t) => /* @__PURE__ */ x(c, {
			...t,
			defaultValue: e?.name
		})
	}), /* @__PURE__ */ x(o, {
		name: "description",
		label: "Description",
		help: "One line, for people who choose a resource.",
		children: (t) => /* @__PURE__ */ x(c, {
			...t,
			defaultValue: e?.description ?? ""
		})
	})] });
}
function w({ resources: e }) {
	return /* @__PURE__ */ S(b, { children: [/* @__PURE__ */ x(d, {
		title: "Catalog",
		context: "Resources that you hand out yourself, such as licenses and lab equipment. Each one asks its own questions.",
		children: /* @__PURE__ */ x(s, {
			trigger: /* @__PURE__ */ x(r, { children: "New resource" }),
			title: "New resource",
			description: "Next, you add its questions and open it for requests.",
			submit: "Add resource",
			action: "/catalog",
			method: "post",
			children: /* @__PURE__ */ x(C, {})
		})
	}), e.length === 0 ? /* @__PURE__ */ x(u, { children: "The catalog is empty. Add a resource that no plugin provides." }) : /* @__PURE__ */ S(p, { children: [/* @__PURE__ */ x(_, { children: /* @__PURE__ */ S(v, { children: [
		/* @__PURE__ */ x(g, { children: "Name" }),
		/* @__PURE__ */ x(g, { children: "Asks for" }),
		/* @__PURE__ */ x(g, { children: "Requests" })
	] }) }), /* @__PURE__ */ x(m, { children: e.map((e) => /* @__PURE__ */ S(v, { children: [
		/* @__PURE__ */ S(h, {
			className: "whitespace-normal",
			children: [/* @__PURE__ */ x(t, {
				href: `/catalog/${e.id}/edit`,
				className: "text-primary font-medium hover:underline",
				children: e.name
			}), /* @__PURE__ */ x("p", {
				className: "text-muted-foreground",
				children: e.description
			})]
		}),
		/* @__PURE__ */ x(h, {
			className: "whitespace-normal",
			children: e.fields.map((e) => e.label).join(", ") || "Nothing extra"
		}),
		/* @__PURE__ */ x(h, { children: e.available ? "Open" : "Closed" })
	] }, e.id)) })] })] });
}
// src/Edit.tsx
function T({ resource: t }) {
	return /* @__PURE__ */ S(b, { children: [
		/* @__PURE__ */ x(d, {
			title: t.name,
			trail: [{
				label: "Catalog",
				href: "/catalog"
			}],
			children: /* @__PURE__ */ x(a, {
				label: "Delete resource",
				question: `Delete ${t.name}?`,
				consequence: "This only works when it has never had an allocation. To stop new requests, close it instead.",
				onConfirm: () => n.delete(`/catalog/${t.id}`)
			})
		}),
		/* @__PURE__ */ x(e, {
			action: `/catalog/${t.id}`,
			method: "put",
			options: { preserveScroll: !0 },
			className: "mb-12 grid max-w-xl gap-5",
			children: ({ processing: e, recentlySuccessful: n }) => /* @__PURE__ */ S(b, { children: [
				/* @__PURE__ */ x(C, { resource: t }),
				/* @__PURE__ */ x(i, {
					name: "available",
					label: "Open for requests",
					defaultChecked: t.available
				}),
				/* @__PURE__ */ S("div", {
					className: "flex items-center gap-3",
					children: [/* @__PURE__ */ x(r, {
						type: "submit",
						disabled: e,
						children: "Save resource"
					}), n && /* @__PURE__ */ x("p", {
						role: "status",
						className: "text-muted-foreground",
						children: "Saved."
					})]
				})
			] })
		}),
		/* @__PURE__ */ x(f, {
			title: "Questions on the request form",
			action: /* @__PURE__ */ x(l, {
				title: "New field",
				variant: "outline",
				action: `/catalog/${t.id}/fields`,
				children: /* @__PURE__ */ x(o, {
					name: "help",
					label: "Help",
					help: "A hint like this one, under the field.",
					children: (e) => /* @__PURE__ */ x(c, { ...e })
				})
			}),
			children: t.fields.length === 0 ? /* @__PURE__ */ x(u, { children: "People only give a justification and an end date. Add a field to ask for something else, such as a number of seats." }) : /* @__PURE__ */ S(p, { children: [/* @__PURE__ */ x(_, { children: /* @__PURE__ */ S(v, { children: [
				/* @__PURE__ */ x(g, { children: "Label" }),
				/* @__PURE__ */ x(g, { children: "Type" }),
				/* @__PURE__ */ x(g, { children: "Required" }),
				/* @__PURE__ */ x(g, { children: /* @__PURE__ */ x("span", {
					className: "sr-only",
					children: "Actions"
				}) })
			] }) }), /* @__PURE__ */ x(m, { children: t.fields.map((e) => /* @__PURE__ */ S(v, { children: [
				/* @__PURE__ */ S(h, {
					className: "whitespace-normal",
					children: [
						e.label,
						" ",
						/* @__PURE__ */ x("span", {
							className: "text-muted-foreground ml-1 font-mono text-xs",
							children: e.name
						}),
						e.help && /* @__PURE__ */ x("p", {
							className: "text-muted-foreground",
							children: e.help
						})
					]
				}),
				/* @__PURE__ */ x(h, { children: y(e.type) }),
				/* @__PURE__ */ x(h, { children: e.required ? "Yes" : "No" }),
				/* @__PURE__ */ x(h, {
					className: "text-right",
					children: /* @__PURE__ */ x(a, {
						size: "sm",
						variant: "ghost",
						label: "Delete",
						question: `Delete “${e.label}”?`,
						consequence: "Forms and pages stop showing it. The answers that people gave are kept but hidden.",
						onConfirm: () => n.delete(`/catalog/${t.id}/fields/${e.name}`, { preserveScroll: !0 })
					})
				})
			] }, e.name)) })] })
		})
	] });
}
// src/index.tsx
var E = {
	Catalog: w,
	Edit: T
};
export { E as default };
