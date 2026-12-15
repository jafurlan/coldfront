import { Button as e, Columns as t, Comments as n, ConfirmButton as r, Field as i, Filters as a, FormDialog as o, Input as s, NativeSelect as c, Nothing as l, Notice as u, PageHeader as d, Pagination as f, Panel as p, StatusBadge as m, Table as h, TableBody as g, TableCell as _, TableHead as v, TableHeader as y, TableRow as b, Tags as x, formatDate as S } from "@coldfront/ui";
import { Link as C, router as w } from "@inertiajs/react";
import { Fragment as T, jsx as E, jsxs as D } from "react/jsx-runtime";
// src/ChargesCard.tsx
function O({ soFar: e, last: t }) {
	return /* @__PURE__ */ E(p, {
		title: "Charges",
		children: /* @__PURE__ */ D("dl", {
			className: "grid gap-1.5",
			children: [/* @__PURE__ */ D("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ E("dt", { children: "This month so far" }), /* @__PURE__ */ E("dd", {
					className: "font-semibold tabular-nums",
					children: e
				})]
			}), t && /* @__PURE__ */ D("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ E("dt", { children: /* @__PURE__ */ E(C, {
					href: t.url,
					className: "text-primary hover:underline",
					children: t.month
				}) }), /* @__PURE__ */ E("dd", {
					className: "tabular-nums",
					children: t.total
				})]
			})]
		})
	});
}
// src/Invoice.tsx
function k(t) {
	let { invoice: r, costCenters: i, canManage: a, discussion: o, voidReason: s } = t, c = [
		"draft",
		"sent",
		"overdue"
	].includes(r.status);
	return /* @__PURE__ */ D("div", {
		className: "max-w-4xl",
		children: [
			/* @__PURE__ */ D(d, {
				title: `Invoice ${r.number}`,
				trail: [{
					label: "Invoices",
					href: "/billing/invoices"
				}],
				status: /* @__PURE__ */ E(m, { status: r.status }),
				context: /* @__PURE__ */ E("div", {
					className: "print:hidden",
					children: /* @__PURE__ */ E(x, { discussion: o })
				}),
				children: [
					/* @__PURE__ */ E(e, {
						variant: "ghost",
						onClick: () => window.print(),
						children: "Print or save as PDF"
					}),
					a && c && /* @__PURE__ */ E(P, { invoice: r }),
					a && (r.status === "draft" ? /* @__PURE__ */ E(M, { ...t }) : c && /* @__PURE__ */ E(N, { ...t }))
				]
			}),
			s && /* @__PURE__ */ E(u, {
				title: "This invoice is void",
				message: s
			}),
			a && r.status === "draft" && /* @__PURE__ */ E(u, {
				title: "Only administrators see this draft",
				message: "Recalculate it after you change rates, allowances or discounts. Sending it fixes the amounts."
			}),
			/* @__PURE__ */ E(A, { ...t }),
			i.length === 0 && /* @__PURE__ */ E(l, { children: "Nothing is charged for this month." }),
			i.map((e) => /* @__PURE__ */ E(p, {
				title: e.name ? `Cost center ${e.name}` : "No cost center",
				children: /* @__PURE__ */ E(j, {
					lines: e.lines,
					total: e.total
				})
			}, e.name)),
			/* @__PURE__ */ D("p", {
				className: "border-foreground mb-12 flex justify-between border-t-2 pt-3 text-xl font-semibold",
				children: ["Total ", /* @__PURE__ */ E("span", {
					className: "tabular-nums",
					children: r.total
				})]
			}),
			/* @__PURE__ */ E(n, { discussion: o })
		]
	});
}
function A({ invoice: e, projectId: t, owner: n, issuedOn: r, paidOn: i, method: a, reference: o }) {
	let s = [
		{
			label: "Project",
			value: /* @__PURE__ */ E(C, {
				href: `/projects/${t}`,
				className: "text-primary hover:underline",
				children: e.project
			})
		},
		{
			label: "For",
			value: e.month
		},
		{
			label: "Billed to",
			value: n
		},
		{
			label: "Sent",
			value: r && S(r)
		},
		{
			label: "Due",
			value: e.due_on && S(e.due_on)
		},
		{
			label: "Paid",
			value: i && S(i)
		},
		{
			label: "Payment",
			value: [a, o].filter(Boolean).join(", ")
		}
	].filter((e) => e.value);
	return /* @__PURE__ */ E("dl", {
		className: "mb-10 flex flex-wrap gap-x-10 gap-y-4",
		children: s.map((e) => /* @__PURE__ */ D("div", { children: [/* @__PURE__ */ E("dt", {
			className: "text-muted-foreground text-xs",
			children: e.label
		}), /* @__PURE__ */ E("dd", { children: e.value })] }, e.label))
	});
}
function j({ lines: e, total: t }) {
	return /* @__PURE__ */ D(h, {
		className: "sm:table-fixed",
		children: [/* @__PURE__ */ E(y, { children: /* @__PURE__ */ D(b, { children: [
			/* @__PURE__ */ E(v, { children: "Resource" }),
			/* @__PURE__ */ E(v, { children: "Used" }),
			/* @__PURE__ */ E(v, { children: "Rate" }),
			/* @__PURE__ */ E(v, {
				className: "text-right",
				children: "Amount"
			})
		] }) }), /* @__PURE__ */ D(g, { children: [e.map((e) => /* @__PURE__ */ D(b, { children: [
			e.kind === "charge" ? /* @__PURE__ */ E(_, { children: /* @__PURE__ */ E(C, {
				href: `/allocations/${e.allocation_id}`,
				className: "text-primary font-medium hover:underline",
				children: e.resource
			}) }) : /* @__PURE__ */ E(_, {
				colSpan: e.kind === "discount" ? 3 : void 0,
				className: "pl-5! whitespace-normal",
				children: e.kind === "allowance" ? "Free allowance" : `Discount: ${e.description}`
			}),
			e.kind !== "discount" && /* @__PURE__ */ D(T, { children: [/* @__PURE__ */ E(_, {
				className: "tabular-nums",
				children: e.quantity
			}), /* @__PURE__ */ E(_, {
				className: "tabular-nums",
				children: e.kind === "charge" && e.price
			})] }),
			/* @__PURE__ */ E(_, {
				className: "text-right tabular-nums",
				children: e.amount
			})
		] }, e.id)), /* @__PURE__ */ D(b, { children: [/* @__PURE__ */ E(_, {
			colSpan: 3,
			children: "Subtotal"
		}), /* @__PURE__ */ E(_, {
			className: "text-right font-medium tabular-nums",
			children: t
		})] })] })]
	});
}
function M({ invoice: t, owner: n }) {
	let i = `/billing/invoices/${t.id}`;
	return /* @__PURE__ */ D(T, { children: [/* @__PURE__ */ E(e, {
		variant: "outline",
		onClick: () => w.put(`${i}/lines`, void 0, { preserveScroll: !0 }),
		children: "Recalculate"
	}), /* @__PURE__ */ E(r, {
		variant: "default",
		label: "Send invoice",
		question: `Send ${t.number} to ${n}?`,
		consequence: `They get an email about ${t.total} for ${t.month}. The amounts can't change after that.`,
		onConfirm: () => w.put(`${i}/status`, { status: "sent" }, { preserveScroll: !0 })
	})] });
}
function N({ invoice: t, methods: n, today: r }) {
	return /* @__PURE__ */ D(o, {
		trigger: /* @__PURE__ */ E(e, { children: "Record payment" }),
		title: "Record payment",
		description: `Marks ${t.number} as paid in full, ${t.total}.`,
		action: `/billing/invoices/${t.id}/status`,
		method: "put",
		transform: (e) => ({
			...e,
			status: "paid"
		}),
		children: [
			/* @__PURE__ */ E(i, {
				name: "paid_on",
				label: "Payment date",
				required: !0,
				children: (e) => /* @__PURE__ */ E(s, {
					...e,
					type: "date",
					max: r,
					defaultValue: r
				})
			}),
			/* @__PURE__ */ E(i, {
				name: "method",
				label: "Method",
				required: !0,
				children: (e) => /* @__PURE__ */ E(c, {
					...e,
					options: n.map((e) => ({
						value: e,
						label: e
					}))
				})
			}),
			/* @__PURE__ */ E(i, {
				name: "reference",
				label: "Reference",
				children: (e) => /* @__PURE__ */ E(s, { ...e })
			})
		]
	});
}
function P({ invoice: t }) {
	return /* @__PURE__ */ E(o, {
		trigger: /* @__PURE__ */ E(e, {
			variant: "outline",
			children: "Void"
		}),
		title: `Void ${t.number}`,
		submit: "Void invoice",
		destructive: !0,
		description: "No one has to pay it. You can draft the month again afterward.",
		action: `/billing/invoices/${t.id}/status`,
		method: "put",
		transform: (e) => ({
			...e,
			status: "void"
		}),
		children: /* @__PURE__ */ E(i, {
			name: "reason",
			label: "Reason",
			help: "The owner sees this if the invoice was sent.",
			required: !0,
			children: (e) => /* @__PURE__ */ E(s, { ...e })
		})
	});
}
// src/Invoices.tsx
function F({ month: n, current: r, invoices: s, filters: u, statuses: p, months: x }) {
	return /* @__PURE__ */ D(T, { children: [/* @__PURE__ */ E(d, {
		title: "Invoices",
		context: "Drafts for a month are made on the first day of the next one, and sent after a review.",
		children: x && /* @__PURE__ */ E(o, {
			trigger: /* @__PURE__ */ E(e, {
				variant: "outline",
				children: "Draft invoices"
			}),
			title: "Draft invoices",
			submit: "Make drafts",
			description: "Projects that already have an invoice for the month are skipped.",
			action: "/billing/invoices",
			method: "post",
			children: /* @__PURE__ */ E(i, {
				name: "month",
				label: "Month",
				required: !0,
				children: (e) => /* @__PURE__ */ E(c, {
					...e,
					options: x
				})
			})
		})
	}), /* @__PURE__ */ D(t, {
		aside: r.length > 0 && /* @__PURE__ */ E(I, {
			month: n,
			projects: r
		}),
		children: [
			/* @__PURE__ */ E(a, {
				action: "/billing/invoices",
				children: /* @__PURE__ */ E(c, {
					name: "status",
					"aria-label": "Status",
					placeholder: "Any status",
					options: p.map((e) => ({
						value: e,
						label: e.charAt(0).toUpperCase() + e.slice(1)
					})),
					defaultValue: u.status
				})
			}),
			s.data.length === 0 ? /* @__PURE__ */ E(l, { children: u.status ? "No invoices match." : "There are no invoices for projects you own." }) : /* @__PURE__ */ D(h, { children: [/* @__PURE__ */ E(y, { children: /* @__PURE__ */ D(b, { children: [
				/* @__PURE__ */ E(v, { children: "Month" }),
				/* @__PURE__ */ E(v, { children: "Project" }),
				/* @__PURE__ */ E(v, { children: "Status" }),
				/* @__PURE__ */ E(v, { children: "Due" }),
				/* @__PURE__ */ E(v, {
					className: "text-right",
					children: "Total"
				})
			] }) }), /* @__PURE__ */ E(g, { children: s.data.map((e) => /* @__PURE__ */ D(b, { children: [
				/* @__PURE__ */ E(_, { children: /* @__PURE__ */ E(C, {
					href: `/billing/invoices/${e.id}`,
					className: "text-primary font-medium hover:underline",
					children: e.month
				}) }),
				/* @__PURE__ */ E(_, { children: e.project }),
				/* @__PURE__ */ E(_, { children: /* @__PURE__ */ E(m, { status: e.status }) }),
				/* @__PURE__ */ E(_, {
					className: "tabular-nums",
					children: e.due_on && S(e.due_on)
				}),
				/* @__PURE__ */ E(_, {
					className: "text-right tabular-nums",
					children: e.total
				})
			] }, e.id)) })] }),
			/* @__PURE__ */ E(f, { links: s.links })
		]
	})] });
}
function I({ month: e, projects: t }) {
	return /* @__PURE__ */ E(p, {
		title: `${e} so far`,
		children: /* @__PURE__ */ E("ul", {
			className: "grid gap-2",
			children: t.map((e) => /* @__PURE__ */ D("li", {
				className: "flex justify-between gap-4",
				children: [/* @__PURE__ */ E(C, {
					href: `/projects/${e.id}`,
					className: "text-primary min-w-0 hover:underline",
					children: e.name
				}), /* @__PURE__ */ E("span", {
					className: "tabular-nums",
					children: e.amount
				})]
			}, e.id))
		})
	});
}
// src/Reductions.tsx
function L({ allowances: t, discounts: n, resources: r, projects: a }) {
	return /* @__PURE__ */ D(T, { children: [
		/* @__PURE__ */ E(d, {
			title: "Allowances and discounts",
			context: "Changes apply to drafts that you recalculate and to later invoices, not to sent ones."
		}),
		/* @__PURE__ */ E(p, {
			title: "Free each month",
			action: /* @__PURE__ */ D(o, {
				trigger: /* @__PURE__ */ E(e, {
					size: "sm",
					variant: "outline",
					children: "New allowance"
				}),
				title: "New allowance",
				submit: "Add allowance",
				description: "Allowances for the same resource add up.",
				action: "/billing/allowances",
				method: "post",
				children: [
					/* @__PURE__ */ E(i, {
						name: "resource",
						label: "Resource",
						required: !0,
						children: (e) => /* @__PURE__ */ E(c, {
							...e,
							placeholder: "Choose one",
							options: r
						})
					}),
					/* @__PURE__ */ E(i, {
						name: "quantity",
						label: "Free each month",
						help: "A size such as 1 TB, or a number of CPU hours.",
						required: !0,
						children: (e) => /* @__PURE__ */ E(s, { ...e })
					}),
					/* @__PURE__ */ E(i, {
						name: "project_id",
						label: "Project",
						children: (e) => /* @__PURE__ */ E(c, {
							...e,
							placeholder: "Every project",
							options: a
						})
					})
				]
			}),
			children: /* @__PURE__ */ E(R, {
				rows: t,
				path: "/billing/allowances",
				kind: "allowance",
				empty: "Nothing is free."
			})
		}),
		/* @__PURE__ */ D(p, {
			title: "Discounts",
			action: /* @__PURE__ */ D(o, {
				trigger: /* @__PURE__ */ E(e, {
					size: "sm",
					variant: "outline",
					children: "New discount"
				}),
				title: "New discount",
				submit: "Add discount",
				description: "Each charge gets one discount, after its allowance.",
				action: "/billing/discounts",
				method: "post",
				children: [
					/* @__PURE__ */ E(i, {
						name: "reason",
						label: "Reason",
						help: "Shown on the invoice.",
						required: !0,
						children: (e) => /* @__PURE__ */ E(s, { ...e })
					}),
					/* @__PURE__ */ D("div", {
						className: "grid grid-cols-2 gap-3",
						children: [/* @__PURE__ */ E(i, {
							name: "percent",
							label: "Percent",
							children: (e) => /* @__PURE__ */ E(s, {
								...e,
								inputMode: "numeric"
							})
						}), /* @__PURE__ */ E(i, {
							name: "amount.dollars",
							label: "Or dollars",
							children: (e) => /* @__PURE__ */ E(s, {
								...e,
								inputMode: "decimal"
							})
						})]
					}),
					/* @__PURE__ */ E(i, {
						name: "resource",
						id: "discount-resource",
						label: "Resource",
						children: (e) => /* @__PURE__ */ E(c, {
							...e,
							placeholder: "Every resource",
							options: r
						})
					}),
					/* @__PURE__ */ E(i, {
						name: "project_id",
						id: "discount-project",
						label: "Project",
						children: (e) => /* @__PURE__ */ E(c, {
							...e,
							placeholder: "Every project",
							options: a
						})
					})
				]
			}),
			children: [/* @__PURE__ */ E(R, {
				rows: n,
				path: "/billing/discounts",
				kind: "discount",
				empty: "There are no discounts.",
				showReason: !0
			}), /* @__PURE__ */ E("p", {
				className: "text-muted-foreground mt-3 max-w-prose",
				children: "The most specific discount wins: first one for both the resource and the project, then one for the resource, then one for the project, then one for everything."
			})]
		})
	] });
}
function R({ rows: e, path: t, kind: n, empty: i, showReason: a }) {
	return e.length === 0 ? /* @__PURE__ */ E(l, { children: i }) : /* @__PURE__ */ D(h, { children: [/* @__PURE__ */ E(y, { children: /* @__PURE__ */ D(b, { children: [
		/* @__PURE__ */ E(v, { children: "Amount" }),
		a && /* @__PURE__ */ E(v, { children: "Reason" }),
		/* @__PURE__ */ E(v, { children: "Resource" }),
		/* @__PURE__ */ E(v, { children: "Project" }),
		/* @__PURE__ */ E(v, { children: /* @__PURE__ */ E("span", {
			className: "sr-only",
			children: "Actions"
		}) })
	] }) }), /* @__PURE__ */ E(g, { children: e.map((e) => /* @__PURE__ */ D(b, { children: [
		/* @__PURE__ */ E(_, {
			className: "font-medium tabular-nums",
			children: e.amount
		}),
		a && /* @__PURE__ */ E(_, {
			className: "whitespace-normal",
			children: e.reason
		}),
		/* @__PURE__ */ E(_, { children: e.resource || "Every resource" }),
		/* @__PURE__ */ E(_, { children: e.project || "Every project" }),
		/* @__PURE__ */ E(_, {
			className: "text-right",
			children: /* @__PURE__ */ E(r, {
				size: "sm",
				variant: "ghost",
				label: "Delete",
				question: `Delete the ${n} of ${e.amount}?`,
				consequence: "Invoices that were sent keep it. Drafts lose it when you recalculate them.",
				onConfirm: () => w.delete(`${t}/${e.id}`, { preserveScroll: !0 })
			})
		})
	] }, e.id)) })] });
}
// src/index.tsx
var z = {
	ChargesCard: O,
	Invoice: k,
	Invoices: F,
	Reductions: L
};
export { z as default };
