import { defineConfig, loadEnv } from "vite";
import eslint from 'vite-plugin-eslint';
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// Kept out of the bundle and resolved at runtime through the page's import map, so that prebuilt
// plugin bundles share the host's single copy. Built by vite.vendor.config.js.
const SHARED = [
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
  "@inertiajs/react",
  "@coldfront/ui",
];

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const appPort = env.APP_PORT ? Number(env.APP_PORT) : 5173;
  return {
    server: {
      port: appPort,
      origin: "http://localhost:" + appPort,
    },
    root: path.resolve(__dirname, "src"),
    resolve: {
      alias: {
        "@coldfront/ui": path.resolve(__dirname, "src/inertia/ui/index.ts"),
        // shadcn/ui generates components that import through "@/", so the CLI and the build
        // have to agree on it. Mirrored in tsconfig.json "paths".
        "@": path.resolve(__dirname, "src"),
      },
    },
    plugins: [eslint(), react(), tailwindcss()],
    base: command === "serve" ? "/static/" : "",
    build: {
      // Where Vite will save its output files.
      // This should be added to django settings.STATICFILES_DIRS
      outDir: path.resolve(__dirname, "bundles"),
      // The vendor build runs first and owns clearing the directory.
      emptyOutDir: false,
      assetsDir: "",
      manifest: "manifest.json",
      rollupOptions: {
        external: SHARED,
        preserveEntrySignatures: "exports-only",
        input: {
          inertia: path.resolve(__dirname, "src/inertia/main.tsx"),
        },
        output: {
          entryFileNames: `[name].js`,
          chunkFileNames: `[name].js`,
          assetFileNames: `[name].[ext]`,
        },
      },
    },
  };
});
