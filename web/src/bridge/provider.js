/**
 * Lending-provider bridge boundary.
 * Intentionally unconfigured: the project owner will choose and connect a
 * provider later, then implement this adapter using verified BNB Chain
 * contracts and that provider's exact callback/repayment requirements.
 * Never place private keys or seed phrases in frontend code.
 */
export const providerBridge = {
  status: "not_configured",
  providerName: null,
  chainId: 56,
  async getAvailability() { throw new Error("No lending provider is configured."); },
  async buildFlashLoanRequest() { throw new Error("Configure and verify a provider adapter before execution."); },
  async estimateRepayment() { throw new Error("Provider fee model is not configured."); }
};
export function assertProviderConfigured() {
  if (providerBridge.status !== "connected") {
    throw new Error("Provider bridge is not connected. Simulation mode only.");
  }
}
