import React from "react";
import { Cable, Code2, ShieldCheck } from "lucide-react";
import { listProviderAdapters } from "./bridge/provider";

export default function ProviderBridgePanel() {
  const providers = listProviderAdapters();
  return <section className="panel provider-bridge-panel">
    <div className="panel-top"><div><b><Cable size={14} style={{display:"inline",verticalAlign:"-2px",marginRight:7}}/>Universal lender adapter bridge</b><small>Protocol-independent integration interface · BNB Chain</small></div><span className="pending-tag">{providers.length} ADAPTER{providers.length===1?"":"S"} REGISTERED</span></div>
    {providers.length ? <div className="provider-adapter-list">{providers.map(p=><div className="provider-adapter" key={p.id}><div className="provider-symbol"><ShieldCheck size={16}/></div><div><b>{p.name}</b><small>Chain ID {p.chainId} · {p.status}</small></div>{p.docsUrl&&<a href={p.docsUrl} target="_blank" rel="noreferrer">Docs ↗</a>}</div>)}</div> : <div className="provider-empty"><div className="provider-empty-icon"><Code2 size={19}/></div><div><b>No lender adapter connected yet</b><p>Add any compatible lender by implementing its adapter module. The bridge standardizes availability, repayment estimates and transaction request building while each protocol keeps its own callback and authorization logic.</p></div></div>}
    <div className="provider-bridge-foot"><span>ADAPTER CONTRACT</span><code>getAvailability · estimateRepayment · buildFlashLoanRequest</code></div>
    <div className="provider-bridge-note">Adding a provider here does not automatically authorize or execute loans. Verify the provider's BNB Chain contracts, supported assets, fees, callback rules and permissions before enabling real transactions.</div>
  </section>;
}
