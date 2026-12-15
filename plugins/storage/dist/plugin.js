import { Button as e, ConfirmButton as t, Field as n, FormDialog as r, Input as i, Meter as a, Nothing as o, PageHeader as s, Panel as c, Table as l, TableBody as u, TableCell as d, TableHead as f, TableHeader as p, TableRow as m } from "@coldfront/ui";
import { Fragment as h, jsx as g, jsxs as _ } from "react/jsx-runtime";
import { router as v } from "@inertiajs/react";
// src/SpaceCard.tsx
function y({ systems: e }) {
	return /* @__PURE__ */ g(c, {
		title: "Space promised",
		children: /* @__PURE__ */ g("ul", {
			className: "grid gap-4",
			children: e.map((e) => /* @__PURE__ */ _("li", { children: [/* @__PURE__ */ _("p", {
				className: "mb-1.5 flex flex-wrap justify-between gap-x-3",
				children: [/* @__PURE__ */ g("span", {
					className: "font-medium",
					children: e.name
				}), /* @__PURE__ */ _("span", {
					className: "text-muted-foreground tabular-nums",
					children: [
						e.promised,
						" of ",
						e.capacity
					]
				})]
			}), /* @__PURE__ */ g(a, {
				label: `Space promised on ${e.name}`,
				percent: e.percent
			})] }, e.id))
		})
	});
}
// src/Systems.tsx
function b({ systems: t, canManage: n }) {
	return /* @__PURE__ */ _(h, { children: [/* @__PURE__ */ g(s, {
		title: "Storage systems",
		context: "Space promised to approved and active allocations.",
		children: n && /* @__PURE__ */ g(r, {
			trigger: /* @__PURE__ */ g(e, { children: "New storage system" }),
			title: "New storage system",
			submit: "Add storage system",
			action: "/storage-systems",
			method: "post",
			children: /* @__PURE__ */ g(S, {})
		})
	}), t.length === 0 ? /* @__PURE__ */ g(o, { children: "No storage system has been added to ColdFront." }) : /* @__PURE__ */ _(l, { children: [/* @__PURE__ */ g(p, { children: /* @__PURE__ */ _(m, { children: [
		/* @__PURE__ */ g(f, { children: "Name" }),
		/* @__PURE__ */ g(f, { children: "Path" }),
		/* @__PURE__ */ g(f, { children: "Promised" }),
		n && /* @__PURE__ */ g(f, { children: /* @__PURE__ */ g("span", {
			className: "sr-only",
			children: "Actions"
		}) })
	] }) }), /* @__PURE__ */ g(u, { children: t.map((e) => /* @__PURE__ */ _(m, { children: [
		/* @__PURE__ */ g(d, {
			className: "font-medium",
			children: e.name
		}),
		/* @__PURE__ */ g(d, {
			className: "font-mono",
			children: e.root_path
		}),
		/* @__PURE__ */ _(d, {
			className: "w-2/5 min-w-48",
			children: [/* @__PURE__ */ _("p", {
				className: "mb-1 tabular-nums",
				children: [
					e.promised,
					" of ",
					e.capacity
				]
			}), /* @__PURE__ */ g(a, {
				label: `Space promised on ${e.name}`,
				percent: e.percent
			})]
		}),
		n && /* @__PURE__ */ g(d, {
			className: "text-right",
			children: /* @__PURE__ */ g(x, { system: e })
		})
	] }, e.id)) })] })] });
}
function x({ system: n }) {
	return /* @__PURE__ */ _(h, { children: [/* @__PURE__ */ g(r, {
		trigger: /* @__PURE__ */ g(e, {
			size: "sm",
			variant: "ghost",
			"aria-label": `Edit ${n.name}`,
			children: "Edit"
		}),
		title: `Edit ${n.name}`,
		submit: "Save storage system",
		action: `/storage-systems/${n.id}`,
		method: "put",
		children: /* @__PURE__ */ g(S, { system: n })
	}), /* @__PURE__ */ g(t, {
		size: "sm",
		variant: "ghost",
		label: "Delete",
		question: `Delete ${n.name}?`,
		consequence: "No one can request it any more. This only works when it has never had an allocation.",
		onConfirm: () => v.delete(`/storage-systems/${n.id}`, { preserveScroll: !0 })
	})] });
}
function S({ system: e }) {
	return /* @__PURE__ */ _(h, { children: [
		/* @__PURE__ */ g(n, {
			name: "name",
			label: "Name",
			required: !0,
			children: (t) => /* @__PURE__ */ g(i, {
				...t,
				defaultValue: e?.name
			})
		}),
		/* @__PURE__ */ g(n, {
			name: "root_path",
			label: "Path",
			help: "Each allocation gets a folder in here.",
			required: !0,
			children: (t) => /* @__PURE__ */ g(i, {
				...t,
				className: "font-mono",
				placeholder: "/projects",
				defaultValue: e?.root_path
			})
		}),
		/* @__PURE__ */ g(n, {
			name: "capacity",
			label: "Capacity",
			help: "A size, such as 500 GB or 10 TB.",
			required: !0,
			children: (t) => /* @__PURE__ */ g(i, {
				...t,
				defaultValue: e?.exact_capacity
			})
		})
	] });
}
// src/UsageCard.tsx
function C({ path: e, used: t, limit: n, percent: r }) {
	return /* @__PURE__ */ _(c, {
		title: "Storage usage",
		children: [
			/* @__PURE__ */ _("p", {
				className: "mb-2 tabular-nums",
				children: [
					t,
					" of ",
					n,
					" used"
				]
			}),
			/* @__PURE__ */ g(a, {
				label: "Storage used",
				percent: r
			}),
			/* @__PURE__ */ g("p", {
				className: "text-muted-foreground mt-3 font-mono text-xs break-words",
				children: e
			})
		]
	});
}
// src/index.tsx
var w = {
	SpaceCard: y,
	Systems: b,
	UsageCard: C
};
export { w as default };
