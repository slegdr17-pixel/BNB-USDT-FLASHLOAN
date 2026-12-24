# Custom lender adapters

Add one JavaScript module per lender in this folder. The terminal automatically loads modules with a default-exported adapter object at build time.

```js
export default {
  id: "your-provider-bsc",
  name: "Your Provider",
  chainId: 56,
  docsUrl: "https://provider.example/docs",

  async getAvailability({ assetAddress, amount }) {
    // Read verified provider contracts/RPC state.
    throw new Error("Implement provider-specific availability checks.");
  },

  async estimateRepayment({ assetAddress, amount }) {
    // Calculate exact fee and repayment from current provider rules.
    throw new Error("Implement provider-specific fee calculation.");
  },

  async buildFlashLoanRequest({ assetAddress, amount, receiver, params }) {
    // Build a request using this provider exact ABI and callback format.
    // Never sign or send a transaction from this adapter.
    throw new Error("Implement provider-specific request construction.");
  }
};
```

A provider is not live merely because its adapter is listed. Implement and test its exact contract addresses, authorization, supported assets, callback authentication, fee calculation and repayment checks. Keep RPC secrets and signing keys out of browser code. Transaction submission must be mediated by a secure signer/wallet flow and independently reviewed contracts.
