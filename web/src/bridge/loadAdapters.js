import { registerProviderAdapter } from "./provider";

/**
 * Drop one adapter module per lender into ./providers.
 * Vite bundles each module at build time; no runtime eval or remote code loading.
 */
const modules = import.meta.glob("./providers/*.js", { eager: true });
for (const [path, module] of Object.entries(modules)) {
  if (module.default && typeof module.default === "object") {
    try { registerProviderAdapter(module.default); }
    catch (error) { console.error(`Could not register lender adapter ${path}:`, error); }
  }
}
