import { bindings, defineConfig, defineWorker } from "cf/config";

// The admin is a thin console: every request with data goes to the KAAJ API.
// Set KAJ_API_URL when building to point it at another API (local testing).
const apiUrl = process.env.KAJ_API_URL ?? "https://kaaj-api.onrender.com";

export default defineConfig({
  worker: defineWorker({
    name: "kaaj-admin",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-23",
    domains: ["kaajadmin.abusufyan.online"],
    workersDev: false,
    previewUrls: false,
    observability: { enabled: true },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      KAJ_API_URL: bindings.text(apiUrl),
    },
  }),
});
