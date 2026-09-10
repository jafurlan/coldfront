function n(t) {
  const [e, a, r] = t.split("-").map(Number);
  return new Date(e, a - 1, r).toLocaleDateString(void 0, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}
export {
  n as f
};
