import { jsxs as a, jsx as t } from "react/jsx-runtime";
import { Button as n, Badge as r } from "@coldfront/ui";
const g = {
  id: "dummy_plugin",
  version: "0.0",
  sdk: "^1.0"
};
function i() {
  return /* @__PURE__ */ a("div", { className: "flex flex-col gap-4", children: [
    /* @__PURE__ */ t("h1", { className: "text-2xl font-semibold", children: "Dummy plugin page" }),
    /* @__PURE__ */ t("p", { "data-testid": "dummy-page", children: "PLUGIN ROUTE" })
  ] });
}
function l() {
  return /* @__PURE__ */ t("p", { "data-testid": "dummy-nested", children: "PLUGIN NESTED ROUTE" });
}
function d({ object: e }) {
  return /* @__PURE__ */ a("div", { "data-testid": "dummy-tab", children: [
    "PLUGIN TAB for ",
    e.id
  ] });
}
function o() {
  return /* @__PURE__ */ t(n, { variant: "ghost", size: "sm", children: "PLUGIN NAVBAR" });
}
function m() {
  return /* @__PURE__ */ t("div", { "data-testid": "dummy-alert", children: "PLUGIN ALERT" });
}
function s({ row: e }) {
  return /* @__PURE__ */ a(r, { variant: "outline", children: [
    "#",
    e.id
  ] });
}
function u(e) {
  return e.config.fail_registration === !0;
}
function f(e) {
  if (e.log.debug("registering"), e.routes.add({
    path: "reports",
    component: i,
    children: [{ path: "detail", component: l }]
  }), e.objectTabs.add({
    id: "dummy",
    model: "ras.allocation",
    label: "Dummy",
    component: d,
    weight: 5e3
  }), e.slots.add("app.navbar.items", { id: "navbar", component: o }), e.slots.add("object.detail.alerts", {
    id: "alert",
    models: ["ras.allocation"],
    component: m
  }), e.tables.addColumn("ras.allocation", { id: "cost", header: "Cost", cell: s }), e.nav.addMenu({
    label: "Dummy Plugin UI",
    groups: [{ label: "Reports", items: [{ label: "Reports", path: "reports" }] }]
  }), e.nav.addItem("Dummy plugin", { label: "Dummy settings", path: "reports" }), u(e))
    throw new Error("Deliberate registration failure");
}
export {
  f as default,
  g as manifest
};
