/**
 * Extensible lender adapter registry.
 *
 * Any lender can be integrated by implementing this interface in its own
 * adapter module and calling registerProviderAdapter(adapter). Protocols
 * differ in authorization, callback, fee and repayment rules; there is no
 * safe universal flash-loan transaction that can skip those details.
 */
const adapters = new Map();
let activeProviderId = null;

export function registerProviderAdapter(adapter) {
  if (!adapter || typeof adapter.id !== "string" || !adapter.id.trim()) {
    throw new Error("Provider adapter requires a stable id.");
  }
  if (!adapter.name || !Number.isInteger(adapter.chainId)) {
    throw new Error("Provider adapter requires a name and numeric chainId.");
  }
  for (const method of ["getAvailability", "estimateRepayment", "buildFlashLoanRequest"]) {
    if (typeof adapter[method] !== "function") {
      throw new Error(`Provider adapter is missing ${method}().`);
    }
  }
  adapters.set(adapter.id, Object.freeze({ ...adapter }));
  if (!activeProviderId) activeProviderId = adapter.id;
  return adapter.id;
}

export function listProviderAdapters() {
  return [...adapters.values()].map(({ id, name, chainId, docsUrl, status = "adapter_ready" }) => ({
    id, name, chainId, docsUrl: docsUrl || null, status
  }));
}

export function selectProviderAdapter(id) {
  if (!adapters.has(id)) throw new Error("Unknown provider adapter.");
  activeProviderId = id;
  return adapters.get(id);
}

export function getActiveProviderAdapter() {
  return activeProviderId ? adapters.get(activeProviderId) || null : null;
}

export async function getProviderAvailability(params) {
  const adapter = getActiveProviderAdapter();
  if (!adapter) throw new Error("No lender adapter has been registered.");
  return adapter.getAvailability(params);
}

export async function estimateProviderRepayment(params) {
  const adapter = getActiveProviderAdapter();
  if (!adapter) throw new Error("No lender adapter has been registered.");
  return adapter.estimateRepayment(params);
}

export async function buildProviderFlashLoanRequest(params) {
  const adapter = getActiveProviderAdapter();
  if (!adapter) throw new Error("No lender adapter has been registered.");
  return adapter.buildFlashLoanRequest(params);
}

export function assertProviderConfigured() {
  if (!getActiveProviderAdapter()) {
    throw new Error("No lender adapter is registered. Simulation mode only.");
  }
}
