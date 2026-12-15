import { Button as e, Comments as t, ConfirmButton as n, Field as r, Input as i, NativeSelect as a, Notice as o, PageHeader as s, Pagination as c, Panel as l, StatusBadge as u, Table as d, TableBody as f, TableCell as p, TableHead as m, TableHeader as h, TableRow as g, Tags as _, cn as v, formatDate as y } from "@coldfront/ui";
import { Form as b, Link as x, router as S } from "@inertiajs/react";
import { Fragment as C, jsx as w, jsxs as T } from "react/jsx-runtime";
// src/ChargesCard.tsx
function E({ soFar: e, last: t }) {
	return /* @__PURE__ */ w(l, {
		title: "Charges",
		children: /* @__PURE__ */ T("dl", {
			className: "grid gap-1.5",
			children: [/* @__PURE__ */ T("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ w("dt", { children: "This month so far" }), /* @__PURE__ */ w("dd", {
					className: "font-semibold tabular-nums",
					children: e
				})]
			}), t && /* @__PURE__ */ T("div", {
				className: "flex justify-between gap-3",
				children: [/* @__PURE__ */ w("dt", { children: /* @__PURE__ */ w(x, {
					href: t.url,
					className: "text-primary hover:underline",
					children: t.month
				}) }), /* @__PURE__ */ w("dd", {
					className: "tabular-nums",
					children: t.total
				})]
			})]
		})
	});
}
// src/Invoice.tsx
function D(n) {
	let { invoice: r, costCenters: i, canManage: a, discussion: c, voidReason: d } = n, f = [
		"draft",
		"sent",
		"overdue"
	].includes(r.status);
	return /* @__PURE__ */ T(C, { children: [
		/* @__PURE__ */ w(s, {
			title: `Invoice ${r.number}`,
			context: /* @__PURE__ */ T("div", {
				className: "grid gap-1.5",
				children: [/* @__PURE__ */ T("span", {
					className: "flex flex-wrap items-center gap-2",
					children: [/* @__PURE__ */ w(u, { status: r.status }), /* @__PURE__ */ w(x, {
						href: `/projects/${n.projectId}`,
						className: "text-primary hover:underline",
						children: r.project
					})]
				}), /* @__PURE__ */ w("div", {
					className: "print:hidden",
					children: /* @__PURE__ */ w(_, { discussion: c })
				})]
			}),
			children: /* @__PURE__ */ w(e, {
				variant: "outline",
				className: "print:hidden",
				onClick: () => window.print(),
				children: "Print or save as PDF"
			})
		}),
		d && /* @__PURE__ */ w(o, {
			title: "This invoice is void",
			message: d
		}),
		/* @__PURE__ */ T("div", {
			className: v(a && f && "grid items-start gap-4 lg:grid-cols-[1fr_20rem] print:grid-cols-1"),
			children: [/* @__PURE__ */ T("div", {
				className: "min-w-0",
				children: [
					/* @__PURE__ */ w(O, { ...n }),
					i.length === 0 && /* @__PURE__ */ w(l, { children: /* @__PURE__ */ w("p", {
						className: "text-muted-foreground",
						children: "Nothing is charged for this month."
					}) }),
					i.map((e) => /* @__PURE__ */ w(l, {
						title: e.name ? `Cost center ${e.name}` : "No cost center",
						flush: !0,
						children: /* @__PURE__ */ w(k, {
							lines: e.lines,
							total: e.total
						})
					}, e.name)),
					/* @__PURE__ */ T("p", {
						className: "mb-6 flex justify-between px-4 text-base font-semibold",
						children: ["Total ", /* @__PURE__ */ w("span", {
							className: "tabular-nums",
							children: r.total
						})]
					}),
					/* @__PURE__ */ w(t, { discussion: c })
				]
			}), a && f && /* @__PURE__ */ T("div", {
				className: "min-w-0 print:hidden",
				children: [r.status === "draft" ? /* @__PURE__ */ w(A, { ...n }) : /* @__PURE__ */ w(j, { ...n }), /* @__PURE__ */ w(M, { id: r.id })]
			})]
		})
	] });
}
function O({ invoice: e, owner: t, issuedOn: n, paidOn: r, method: i, reference: a }) {
	let o = [
		{
			label: "For",
			value: e.month
		},
		{
			label: "Billed to",
			value: t
		},
		{
			label: "Sent",
			value: n && y(n)
		},
		{
			label: "Due",
			value: e.due_on && y(e.due_on)
		},
		{
			label: "Paid",
			value: r && y(r)
		},
		{
			label: "Payment",
			value: [i, a].filter(Boolean).join(", ")
		}
	].filter((e) => e.value);
	return /* @__PURE__ */ w("dl", {
		className: "mb-5 flex flex-wrap gap-x-10 gap-y-3 px-4",
		children: o.map((e) => /* @__PURE__ */ T("div", { children: [/* @__PURE__ */ w("dt", {
			className: "text-muted-foreground text-xs",
			children: e.label
		}), /* @__PURE__ */ w("dd", { children: e.value })] }, e.label))
	});
}
function k({ lines: e, total: t }) {
	return /* @__PURE__ */ T(d, {
		className: "sm:table-fixed",
		children: [/* @__PURE__ */ w(h, { children: /* @__PURE__ */ T(g, { children: [
			/* @__PURE__ */ w(m, {
				className: "px-4",
				children: "Resource"
			}),
			/* @__PURE__ */ w(m, { children: "Used" }),
			/* @__PURE__ */ w(m, { children: "Rate" }),
			/* @__PURE__ */ w(m, {
				className: "px-4 text-right",
				children: "Amount"
			})
		] }) }), /* @__PURE__ */ T(f, { children: [e.map((e) => /* @__PURE__ */ T(g, { children: [
			e.kind === "charge" ? /* @__PURE__ */ w(p, {
				className: "px-4",
				children: /* @__PURE__ */ w(x, {
					href: `/allocations/${e.allocation_id}`,
					className: "text-primary font-medium hover:underline",
					children: e.resource
				})
			}) : /* @__PURE__ */ w(p, {
				colSpan: e.kind === "discount" ? 3 : void 0,
				className: "px-4 pl-8 whitespace-normal",
				children: e.kind === "allowance" ? "Free allowance" : `Discount: ${e.description}`
			}),
			e.kind !== "discount" && /* @__PURE__ */ T(C, { children: [/* @__PURE__ */ w(p, {
				className: "tabular-nums",
				children: e.quantity
			}), /* @__PURE__ */ w(p, {
				className: "tabular-nums",
				children: e.kind === "charge" && e.price
			})] }),
			/* @__PURE__ */ w(p, {
				className: "px-4 text-right tabular-nums",
				children: e.amount
			})
		] }, e.id)), /* @__PURE__ */ T(g, { children: [/* @__PURE__ */ w(p, {
			colSpan: 3,
			className: "px-4",
			children: "Subtotal"
		}), /* @__PURE__ */ w(p, {
			className: "px-4 text-right font-medium tabular-nums",
			children: t
		})] })] })]
	});
}
function A({ invoice: t, owner: n }) {
	let r = `/billing/invoices/${t.id}`;
	return /* @__PURE__ */ T(l, {
		title: "Review",
		children: [/* @__PURE__ */ T("p", {
			className: "mb-3",
			children: [
				"Only administrators see a draft. Sending it emails ",
				n,
				" and fixes the amounts."
			]
		}), /* @__PURE__ */ T("div", {
			className: "flex flex-wrap gap-2",
			children: [/* @__PURE__ */ w(e, {
				onClick: () => S.put(`${r}/status`, { status: "sent" }, { preserveScroll: !0 }),
				children: "Send invoice"
			}), /* @__PURE__ */ w(e, {
				variant: "outline",
				onClick: () => S.put(`${r}/lines`, void 0, { preserveScroll: !0 }),
				children: "Recalculate"
			})]
		})]
	});
}
function j({ invoice: t, methods: n, today: o }) {
	return /* @__PURE__ */ w(l, {
		title: "Record payment",
		children: /* @__PURE__ */ w(b, {
			action: `/billing/invoices/${t.id}/status`,
			method: "put",
			transform: (e) => ({
				...e,
				status: "paid"
			}),
			options: { preserveScroll: !0 },
			className: "grid gap-3",
			children: ({ processing: s }) => /* @__PURE__ */ T(C, { children: [
				/* @__PURE__ */ w(r, {
					name: "paid_on",
					label: "Payment date",
					required: !0,
					children: (e) => /* @__PURE__ */ w(i, {
						...e,
						type: "date",
						max: o,
						defaultValue: o
					})
				}),
				/* @__PURE__ */ w(r, {
					name: "method",
					label: "Method",
					required: !0,
					children: (e) => /* @__PURE__ */ w(a, {
						...e,
						options: n.map((e) => ({
							value: e,
							label: e
						}))
					})
				}),
				/* @__PURE__ */ w(r, {
					name: "reference",
					label: "Reference",
					children: (e) => /* @__PURE__ */ w(i, { ...e })
				}),
				/* @__PURE__ */ T(e, {
					type: "submit",
					disabled: s,
					children: [
						"Record ",
						t.total,
						" as paid"
					]
				})
			] })
		})
	});
}
function M({ id: t }) {
	return /* @__PURE__ */ w(l, {
		title: "Void invoice",
		children: /* @__PURE__ */ w(b, {
			action: `/billing/invoices/${t}/status`,
			method: "put",
			transform: (e) => ({
				...e,
				status: "void"
			}),
			options: { preserveScroll: !0 },
			className: "grid gap-3",
			children: ({ processing: t }) => /* @__PURE__ */ T(C, { children: [/* @__PURE__ */ w(r, {
				name: "reason",
				label: "Reason",
				help: "You can draft the month again afterward.",
				required: !0,
				children: (e) => /* @__PURE__ */ w(i, { ...e })
			}), /* @__PURE__ */ w(e, {
				type: "submit",
				variant: "outline",
				disabled: t,
				children: "Void invoice"
			})] })
		})
	});
}
// src/Invoices.tsx
function N({ month: t, current: n, invoices: i, filters: o, statuses: _, months: v }) {
	return /* @__PURE__ */ T(C, { children: [/* @__PURE__ */ w(s, {
		title: "Invoices",
		context: "Drafts for a month are made on the first day of the next one, and sent after a review."
	}), /* @__PURE__ */ T("div", {
		className: v ? "grid items-start gap-4 lg:grid-cols-[1fr_20rem]" : void 0,
		children: [/* @__PURE__ */ T("div", {
			className: "min-w-0",
			children: [
				/* @__PURE__ */ T(b, {
					action: "/billing/invoices",
					method: "get",
					className: "mb-4 flex items-center gap-2",
					children: [/* @__PURE__ */ w(a, {
						name: "status",
						"aria-label": "Status",
						className: "w-40",
						placeholder: "Any status",
						options: _.map((e) => ({
							value: e,
							label: e.charAt(0).toUpperCase() + e.slice(1)
						})),
						defaultValue: o.status
					}), /* @__PURE__ */ w(e, {
						type: "submit",
						variant: "outline",
						children: "Filter"
					})]
				}),
				/* @__PURE__ */ w(l, {
					flush: !0,
					children: i.data.length === 0 ? /* @__PURE__ */ w("p", {
						className: "text-muted-foreground px-4 py-6 text-center",
						children: o.status ? "No invoices match." : "There are no invoices for projects you own."
					}) : /* @__PURE__ */ T(d, { children: [/* @__PURE__ */ w(h, { children: /* @__PURE__ */ T(g, { children: [
						/* @__PURE__ */ w(m, {
							className: "px-4",
							children: "Month"
						}),
						/* @__PURE__ */ w(m, { children: "Project" }),
						/* @__PURE__ */ w(m, { children: "Status" }),
						/* @__PURE__ */ w(m, { children: "Due" }),
						/* @__PURE__ */ w(m, {
							className: "px-4 text-right",
							children: "Total"
						})
					] }) }), /* @__PURE__ */ w(f, { children: i.data.map((e) => /* @__PURE__ */ T(g, { children: [
						/* @__PURE__ */ w(p, {
							className: "px-4",
							children: /* @__PURE__ */ w(x, {
								href: `/billing/invoices/${e.id}`,
								className: "text-primary font-medium hover:underline",
								children: e.month
							})
						}),
						/* @__PURE__ */ w(p, { children: e.project }),
						/* @__PURE__ */ w(p, { children: /* @__PURE__ */ w(u, { status: e.status }) }),
						/* @__PURE__ */ w(p, {
							className: "tabular-nums",
							children: e.due_on && y(e.due_on)
						}),
						/* @__PURE__ */ w(p, {
							className: "px-4 text-right tabular-nums",
							children: e.total
						})
					] }, e.id)) })] })
				}),
				/* @__PURE__ */ w(c, { links: i.links })
			]
		}), /* @__PURE__ */ T("div", {
			className: "min-w-0",
			children: [v && /* @__PURE__ */ w(l, {
				title: "Draft invoices",
				children: /* @__PURE__ */ w(b, {
					action: "/billing/invoices",
					method: "post",
					className: "grid gap-3",
					children: ({ processing: t, recentlySuccessful: n }) => /* @__PURE__ */ T(C, { children: [
						/* @__PURE__ */ w(r, {
							name: "month",
							label: "Month",
							help: "Projects that already have an invoice for the month are skipped.",
							required: !0,
							children: (e) => /* @__PURE__ */ w(a, {
								...e,
								options: v
							})
						}),
						/* @__PURE__ */ w(e, {
							type: "submit",
							variant: "outline",
							disabled: t,
							children: "Make drafts"
						}),
						n && /* @__PURE__ */ w("p", {
							role: "status",
							children: "The drafts are in the list."
						})
					] })
				})
			}), n.length > 0 && /* @__PURE__ */ w(l, {
				title: `${t} so far`,
				flush: !0,
				children: /* @__PURE__ */ w("ul", {
					className: "divide-y",
					children: n.map((e) => /* @__PURE__ */ T("li", {
						className: "flex justify-between gap-4 px-4 py-2.5",
						children: [/* @__PURE__ */ w(x, {
							href: `/projects/${e.id}`,
							className: "text-primary min-w-0 hover:underline",
							children: e.name
						}), /* @__PURE__ */ w("span", {
							className: "tabular-nums",
							children: e.amount
						})]
					}, e.id))
				})
			})]
		})]
	})] });
}
// src/Reductions.tsx
function P({ allowances: t, discounts: n, resources: o, projects: c }) {
	return /* @__PURE__ */ T(C, { children: [
		/* @__PURE__ */ w(s, {
			title: "Allowances and discounts",
			context: "Changes apply to drafts that you recalculate and to later invoices, not to sent ones."
		}),
		/* @__PURE__ */ T("section", {
			className: "mb-4 grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_20rem]",
			children: [/* @__PURE__ */ w(l, {
				title: "Free each month",
				flush: !0,
				children: /* @__PURE__ */ w(F, {
					rows: t,
					path: "/billing/allowances",
					empty: "Nothing is free."
				})
			}), /* @__PURE__ */ w(l, {
				title: "New allowance",
				children: /* @__PURE__ */ w(b, {
					action: "/billing/allowances",
					method: "post",
					resetOnSuccess: !0,
					className: "grid gap-3",
					children: ({ processing: t }) => /* @__PURE__ */ T(C, { children: [
						/* @__PURE__ */ w(r, {
							name: "resource",
							label: "Resource",
							required: !0,
							children: (e) => /* @__PURE__ */ w(a, {
								...e,
								placeholder: "Choose one",
								options: o
							})
						}),
						/* @__PURE__ */ w(r, {
							name: "quantity",
							label: "Free each month",
							help: "A size such as 1 TB, or a number of CPU hours.",
							required: !0,
							children: (e) => /* @__PURE__ */ w(i, { ...e })
						}),
						/* @__PURE__ */ w(r, {
							name: "project_id",
							label: "Project",
							children: (e) => /* @__PURE__ */ w(a, {
								...e,
								placeholder: "Every project",
								options: c
							})
						}),
						/* @__PURE__ */ w(e, {
							type: "submit",
							disabled: t,
							children: "Add allowance"
						})
					] })
				})
			})]
		}),
		/* @__PURE__ */ T("section", {
			className: "grid items-start gap-4 *:min-w-0 lg:grid-cols-[1fr_20rem]",
			children: [/* @__PURE__ */ T("div", {
				className: "min-w-0",
				children: [/* @__PURE__ */ w(l, {
					title: "Discounts",
					flush: !0,
					children: /* @__PURE__ */ w(F, {
						rows: n,
						path: "/billing/discounts",
						empty: "There are no discounts.",
						showReason: !0
					})
				}), /* @__PURE__ */ w("p", {
					className: "text-muted-foreground max-w-prose px-4",
					children: "Each charge gets one discount, after its allowance. One for both the resource and the project wins, then one for the resource, then one for the project, then one for everything."
				})]
			}), /* @__PURE__ */ w(l, {
				title: "New discount",
				children: /* @__PURE__ */ w(b, {
					action: "/billing/discounts",
					method: "post",
					resetOnSuccess: !0,
					className: "grid gap-3",
					children: ({ processing: t }) => /* @__PURE__ */ T(C, { children: [
						/* @__PURE__ */ w(r, {
							name: "reason",
							label: "Reason",
							help: "Shown on the invoice.",
							required: !0,
							children: (e) => /* @__PURE__ */ w(i, { ...e })
						}),
						/* @__PURE__ */ T("div", {
							className: "grid grid-cols-2 gap-3",
							children: [/* @__PURE__ */ w(r, {
								name: "percent",
								label: "Percent",
								children: (e) => /* @__PURE__ */ w(i, {
									...e,
									inputMode: "numeric"
								})
							}), /* @__PURE__ */ w(r, {
								name: "amount.dollars",
								label: "Or dollars",
								children: (e) => /* @__PURE__ */ w(i, {
									...e,
									inputMode: "decimal"
								})
							})]
						}),
						/* @__PURE__ */ w(r, {
							name: "resource",
							id: "discount-resource",
							label: "Resource",
							children: (e) => /* @__PURE__ */ w(a, {
								...e,
								placeholder: "Every resource",
								options: o
							})
						}),
						/* @__PURE__ */ w(r, {
							name: "project_id",
							id: "discount-project",
							label: "Project",
							children: (e) => /* @__PURE__ */ w(a, {
								...e,
								placeholder: "Every project",
								options: c
							})
						}),
						/* @__PURE__ */ w(e, {
							type: "submit",
							disabled: t,
							children: "Add discount"
						})
					] })
				})
			})]
		})
	] });
}
function F({ rows: e, path: t, empty: r, showReason: i }) {
	return e.length === 0 ? /* @__PURE__ */ w("p", {
		className: "text-muted-foreground px-4 py-6 text-center",
		children: r
	}) : /* @__PURE__ */ T(d, { children: [/* @__PURE__ */ w(h, { children: /* @__PURE__ */ T(g, { children: [
		/* @__PURE__ */ w(m, {
			className: "px-4",
			children: "Amount"
		}),
		i && /* @__PURE__ */ w(m, { children: "Reason" }),
		/* @__PURE__ */ w(m, { children: "Resource" }),
		/* @__PURE__ */ w(m, { children: "Project" }),
		/* @__PURE__ */ w(m, { children: /* @__PURE__ */ w("span", {
			className: "sr-only",
			children: "Actions"
		}) })
	] }) }), /* @__PURE__ */ w(f, { children: e.map((e) => /* @__PURE__ */ T(g, { children: [
		/* @__PURE__ */ w(p, {
			className: "px-4 font-medium tabular-nums",
			children: e.amount
		}),
		i && /* @__PURE__ */ w(p, {
			className: "whitespace-normal",
			children: e.reason
		}),
		/* @__PURE__ */ w(p, { children: e.resource || "Every resource" }),
		/* @__PURE__ */ w(p, { children: e.project || "Every project" }),
		/* @__PURE__ */ w(p, {
			className: "pr-4 text-right",
			children: /* @__PURE__ */ w(n, {
				size: "sm",
				label: "Delete",
				confirm: "Confirm delete",
				onConfirm: () => S.delete(`${t}/${e.id}`, { preserveScroll: !0 })
			})
		})
	] }, e.id)) })] });
}
// src/index.tsx
var I = {
	ChargesCard: E,
	Invoice: D,
	Invoices: N,
	Reductions: P
};
export { I as default };
