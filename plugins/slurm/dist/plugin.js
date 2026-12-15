import { Button as e, CheckField as t, ConfirmButton as n, Field as r, FormDialog as i, Input as a, Meter as o, Nothing as s, PageHeader as c, Panel as l, Table as u, TableBody as d, TableCell as f, TableHead as p, TableHeader as m, TableRow as h } from "@coldfront/ui";
import { useState as g } from "react";
import { Fragment as _, jsx as v, jsxs as y } from "react/jsx-runtime";
import { Link as b, router as x } from "@inertiajs/react";
// src/AccountCard.tsx
function S({ cluster: t, account: n, partition: r, qos: i, usedHours: a, hours: s }) {
	let [c, u] = g(!1), d = [
		`--account=${n}`,
		r && `--partition=${r}`,
		i && `--qos=${i}`
	].filter(Boolean);
	return /* @__PURE__ */ y(l, {
		title: "CPU time",
		children: [
			/* @__PURE__ */ y("p", {
				className: "mb-2 tabular-nums",
				children: [
					a.toLocaleString(),
					" of ",
					s.toLocaleString(),
					" hours used"
				]
			}),
			/* @__PURE__ */ v(o, {
				label: "CPU hours used",
				percent: a / s * 100
			}),
			/* @__PURE__ */ y("p", {
				className: "text-muted-foreground mt-4 mb-1",
				children: [
					"Submit jobs on ",
					t,
					" with"
				]
			}),
			/* @__PURE__ */ v("code", {
				className: "bg-muted block rounded-sm px-2 py-1.5 font-mono text-xs break-words",
				children: d.map((e) => /* @__PURE__ */ v("span", {
					className: "block",
					children: e
				}, e))
			}),
			/* @__PURE__ */ v(e, {
				size: "sm",
				variant: "outline",
				className: "mt-2",
				onClick: () => {
					navigator.clipboard.writeText(d.join(" ")).then(() => u(!0));
				},
				children: c ? "Copied" : "Copy options"
			})
		]
	});
}
// src/forms.tsx
function C({ help: e, value: t }) {
	return /* @__PURE__ */ v(r, {
		name: "name",
		label: "Name",
		help: e,
		required: !0,
		children: (e) => /* @__PURE__ */ v(a, {
			...e,
			autoCapitalize: "none",
			spellCheck: !1,
			className: "font-mono",
			defaultValue: t
		})
	});
}
function w({ cluster: e }) {
	return /* @__PURE__ */ v(C, {
		help: "The ClusterName in slurm.conf.",
		value: e?.name
	});
}
function T({ partition: e }) {
	return /* @__PURE__ */ y(_, { children: [
		/* @__PURE__ */ v(C, {
			help: "The PartitionName in slurm.conf.",
			value: e?.name
		}),
		/* @__PURE__ */ v(r, {
			name: "nodes",
			label: "Nodes",
			required: !0,
			children: (t) => /* @__PURE__ */ v(a, {
				...t,
				type: "number",
				min: 1,
				defaultValue: e?.nodes
			})
		}),
		/* @__PURE__ */ v(r, {
			name: "max_hours",
			label: "Longest job",
			help: "In hours.",
			required: !0,
			children: (t) => /* @__PURE__ */ v(a, {
				...t,
				type: "number",
				min: 1,
				defaultValue: e?.max_hours
			})
		}),
		/* @__PURE__ */ v(t, {
			name: "up",
			label: "Up, so people can request it",
			defaultChecked: e?.up ?? !0
		})
	] });
}
function E({ level: e }) {
	return /* @__PURE__ */ y(_, { children: [/* @__PURE__ */ v(r, {
		name: "description",
		label: "Label",
		help: "What people see when they choose.",
		required: !0,
		children: (t) => /* @__PURE__ */ v(a, {
			...t,
			defaultValue: e?.description
		})
	}), /* @__PURE__ */ v(C, {
		help: "The name of the QOS in Slurm.",
		value: e?.name
	})] });
}
// src/Clusters.tsx
function D({ clusters: t, levels: n, canManage: r }) {
	return /* @__PURE__ */ y(_, { children: [
		/* @__PURE__ */ v(c, {
			title: "Clusters",
			context: "Slurm clusters and their partitions.",
			children: r && /* @__PURE__ */ v(i, {
				trigger: /* @__PURE__ */ v(e, { children: "New cluster" }),
				title: "New cluster",
				submit: "Add cluster",
				action: "/slurm/clusters",
				method: "post",
				children: /* @__PURE__ */ v(w, {})
			})
		}),
		t.length === 0 && /* @__PURE__ */ v(s, { children: "No cluster has been added to ColdFront." }),
		t.map((t) => /* @__PURE__ */ v(l, {
			title: t.name,
			action: /* @__PURE__ */ y("div", {
				className: "flex flex-wrap items-center gap-2",
				children: [r && /* @__PURE__ */ v(O, { cluster: t }), /* @__PURE__ */ v(e, {
					size: "sm",
					variant: "outline",
					asChild: !0,
					children: /* @__PURE__ */ v(b, {
						href: `/allocations/create?type=slurm.cluster&resource=${t.id}`,
						children: "Request whole cluster"
					})
				})]
			}),
			children: t.partitions.length === 0 ? /* @__PURE__ */ v(s, { children: "This cluster has no partitions." }) : /* @__PURE__ */ v(k, {
				cluster: t,
				canManage: r
			})
		}, t.id)),
		r && /* @__PURE__ */ v(A, { levels: n })
	] });
}
function O({ cluster: t }) {
	return /* @__PURE__ */ y(_, { children: [
		/* @__PURE__ */ v(i, {
			trigger: /* @__PURE__ */ v(e, {
				size: "sm",
				variant: "ghost",
				"aria-label": `Rename ${t.name}`,
				children: "Rename"
			}),
			title: `Rename ${t.name}`,
			submit: "Save cluster",
			action: `/slurm/clusters/${t.id}`,
			method: "put",
			children: /* @__PURE__ */ v(w, { cluster: t })
		}),
		/* @__PURE__ */ v(n, {
			size: "sm",
			variant: "ghost",
			label: "Delete",
			question: `Delete ${t.name}?`,
			consequence: "No one can request it any more. This only works when it has no partitions and has never had an allocation.",
			onConfirm: () => x.delete(`/slurm/clusters/${t.id}`, { preserveScroll: !0 })
		}),
		/* @__PURE__ */ v(i, {
			trigger: /* @__PURE__ */ v(e, {
				size: "sm",
				variant: "outline",
				"aria-label": `New partition on ${t.name}`,
				children: "New partition"
			}),
			title: `New partition on ${t.name}`,
			submit: "Add partition",
			action: `/slurm/clusters/${t.id}/partitions`,
			method: "post",
			children: /* @__PURE__ */ v(T, {})
		})
	] });
}
function k({ cluster: t, canManage: r }) {
	return /* @__PURE__ */ y(u, { children: [/* @__PURE__ */ v(m, { children: /* @__PURE__ */ y(h, { children: [
		/* @__PURE__ */ v(p, { children: "Partition" }),
		/* @__PURE__ */ v(p, {
			className: "text-right",
			children: "Nodes"
		}),
		/* @__PURE__ */ v(p, {
			className: "text-right",
			children: "Longest job"
		}),
		/* @__PURE__ */ v(p, {
			className: "text-right",
			children: "State"
		}),
		r && /* @__PURE__ */ v(p, {
			className: "w-36",
			children: /* @__PURE__ */ v("span", {
				className: "sr-only",
				children: "Actions"
			})
		})
	] }) }), /* @__PURE__ */ v(d, { children: t.partitions.map((t) => /* @__PURE__ */ y(h, { children: [
		/* @__PURE__ */ v(f, {
			className: "font-mono",
			children: t.name
		}),
		/* @__PURE__ */ v(f, {
			className: "text-right tabular-nums",
			children: t.nodes
		}),
		/* @__PURE__ */ y(f, {
			className: "text-right tabular-nums",
			children: [t.max_hours, " hours"]
		}),
		/* @__PURE__ */ v(f, {
			className: "text-right",
			children: t.up ? "Up" : /* @__PURE__ */ v("span", {
				className: "text-destructive font-medium",
				children: "Down"
			})
		}),
		r && /* @__PURE__ */ y(f, {
			className: "text-right",
			children: [/* @__PURE__ */ v(i, {
				trigger: /* @__PURE__ */ v(e, {
					size: "sm",
					variant: "ghost",
					"aria-label": `Edit ${t.name}`,
					children: "Edit"
				}),
				title: `Edit ${t.name}`,
				submit: "Save partition",
				action: `/slurm/partitions/${t.id}`,
				method: "put",
				children: /* @__PURE__ */ v(T, { partition: t })
			}), /* @__PURE__ */ v(n, {
				size: "sm",
				variant: "ghost",
				label: "Delete",
				question: `Delete ${t.name}?`,
				consequence: "This only works when it has never had an allocation. To stop new requests, edit it and mark it as down.",
				onConfirm: () => x.delete(`/slurm/partitions/${t.id}`, { preserveScroll: !0 })
			})]
		})
	] }, t.id)) })] });
}
function A({ levels: t }) {
	return /* @__PURE__ */ y(l, {
		title: "Priorities",
		action: /* @__PURE__ */ v(i, {
			trigger: /* @__PURE__ */ v(e, {
				size: "sm",
				variant: "outline",
				children: "New priority"
			}),
			title: "New priority",
			submit: "Add priority",
			action: "/slurm/qos",
			method: "post",
			children: /* @__PURE__ */ v(E, {})
		}),
		children: [/* @__PURE__ */ v("p", {
			className: "text-muted-foreground mb-3 max-w-prose",
			children: "People choose one when they request time on a cluster."
		}), t.length === 0 ? /* @__PURE__ */ v(s, { children: "There are no priorities, so every job uses the cluster's default." }) : /* @__PURE__ */ y(u, { children: [/* @__PURE__ */ v(m, { children: /* @__PURE__ */ y(h, { children: [
			/* @__PURE__ */ v(p, { children: "Label" }),
			/* @__PURE__ */ v(p, { children: "QOS" }),
			/* @__PURE__ */ v(p, {
				className: "w-36",
				children: /* @__PURE__ */ v("span", {
					className: "sr-only",
					children: "Actions"
				})
			})
		] }) }), /* @__PURE__ */ v(d, { children: t.map((t) => /* @__PURE__ */ y(h, { children: [
			/* @__PURE__ */ v(f, {
				className: "whitespace-normal",
				children: t.description
			}),
			/* @__PURE__ */ v(f, {
				className: "font-mono",
				children: t.name
			}),
			/* @__PURE__ */ y(f, {
				className: "text-right",
				children: [/* @__PURE__ */ v(i, {
					trigger: /* @__PURE__ */ v(e, {
						size: "sm",
						variant: "ghost",
						"aria-label": `Edit ${t.name}`,
						children: "Edit"
					}),
					title: `Edit ${t.name}`,
					submit: "Save priority",
					action: `/slurm/qos/${t.id}`,
					method: "put",
					children: /* @__PURE__ */ v(E, { level: t })
				}), /* @__PURE__ */ v(n, {
					size: "sm",
					variant: "ghost",
					label: "Delete",
					question: `Delete ${t.name}?`,
					consequence: "Requests stop offering it. This only works when no open allocation uses it.",
					onConfirm: () => x.delete(`/slurm/qos/${t.id}`, { preserveScroll: !0 })
				})]
			})
		] }, t.id)) })] })]
	});
}
// src/index.tsx
var j = {
	AccountCard: S,
	Clusters: D
};
export { j as default };
