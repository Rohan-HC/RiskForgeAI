const demo = process.env.RISKFORGE_MODE !== "local";
export default {
  ...(demo ? { output: "export" } : {}),
  env: { NEXT_PUBLIC_DEMO: String(demo) },
  devIndicators: false,
  poweredByHeader: false,
};
