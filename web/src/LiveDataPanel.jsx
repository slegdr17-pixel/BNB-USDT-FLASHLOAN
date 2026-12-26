import React, { useCallback, useEffect, useState } from "react";
import { Activity, ExternalLink, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { fetchBscDexMarkets, fetchVenusMarkets } from "./data/liveMarketData";

const BSC_RPC = "https://bsc-dataseed.binance.org/";
async function fetchBscRpcStatus() {
  const [chainResponse, blockResponse] = await Promise.all([
    fetch(BSC_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) }),
    fetch(BSC_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "eth_blockNumber", params: [] }) })
  ]);
  if (!chainResponse.ok || !blockResponse.ok) throw new Error("BSC RPC endpoint unavailable");
  const [chain, block] = await Promise.all([chainResponse.json(), blockResponse.json()]);
  if (chain.error || block.error) throw new Error(chain.error?.message || block.error?.message || "BSC RPC error");
  const chainId = Number(BigInt(chain.result));
  if (chainId !== 56) throw new Error(`Wrong chain ID: ${chainId}`);
  return { chainId, blockNumber: Number(BigInt(block.result)), observedAt: new Date().toISOString() };
}

const usd = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: n >= 1e6 ? "compact" : "standard", maximumFractionDigits: n >= 100 ? 2 : 6 }).format(n || 0);

export default function LiveDataPanel({ onData, onRpcStatus }) {
  const [pairs, setPairs] = useState([]);
  const [venus, setVenus] = useState(null);
  const [rpcStatus, setRpcStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState(null);
  const [errors, setErrors] = useState([]);
  const refresh = useCallback(async () => {
    setLoading(true);
    const outcomes = await Promise.allSettled([fetchBscDexMarkets(), fetchVenusMarkets(), fetchBscRpcStatus()]);
    const nextErrors = [];
    if (outcomes[0].status === "fulfilled") { setPairs(outcomes[0].value); onData?.(outcomes[0].value); }
    else nextErrors.push("DEX market feed: " + outcomes[0].reason.message);
    if (outcomes[1].status === "fulfilled") setVenus(outcomes[1].value);
    else nextErrors.push("Venus API: " + outcomes[1].reason.message);
    if (outcomes[2].status === "fulfilled") { setRpcStatus(outcomes[2].value); onRpcStatus?.(outcomes[2].value); }
    else { setRpcStatus(null); onRpcStatus?.(null); nextErrors.push("BSC RPC: " + outcomes[2].reason.message); }
    setErrors(nextErrors);
    setUpdated(new Date());
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 30000); return () => window.clearInterval(timer); }, [refresh]);

  return <section className="panel live-data-panel">
    <div className="panel-top"><div><b><Activity size={14} style={{display:"inline",verticalAlign:"-2px",marginRight:7}}/>Live BNB Chain data connections</b><small>DexScreener indexed markets + direct BSC JSON-RPC · refresh every 30 seconds</small></div><div className="panel-tools"><span className="feed-live"><i/>{loading ? "SYNCING" : errors.length ? "PARTIAL" : "LIVE READ-ONLY"}</span><button className="icon-btn" onClick={refresh} aria-label="Refresh live feeds"><RefreshCw size={14}/></button></div></div>
    {errors.length > 0 && <div className="feed-warning">{errors.map(e=><div key={e}>{e}</div>)}</div>}
    <div className="feed-summary"><div><span>DEX PAIRS INDEXED</span><strong>{pairs.length || "—"}</strong></div><div><span>VENUS MARKETS API</span><strong>{venus ? "CONNECTED" : "—"}</strong></div><div><span>BSC RPC · CHAIN 56</span><strong>{rpcStatus ? "CONNECTED" : "OFFLINE"}</strong></div><div><span>LATEST BLOCK</span><strong>{rpcStatus ? rpcStatus.blockNumber.toLocaleString() : "—"}</strong></div><div><span>LAST OBSERVED</span><strong>{updated ? updated.toLocaleTimeString() : "—"}</strong></div></div>
    <div className="table-wrap"><table><thead><tr><th>PAIR</th><th>VENUE</th><th>PRICE USD</th><th>LIQUIDITY</th><th>24H VOLUME</th><th>24H CHANGE</th><th>FEED</th></tr></thead><tbody>
      {pairs.map(p=><tr key={p.pairAddress}><td className="pair-cell">{p.base} / {p.quote}</td><td>{p.dexId}</td><td className="number">{usd(p.priceUsd)}</td><td className="number">{usd(p.liquidityUsd)}</td><td className="number">{usd(p.volume24h)}</td><td className={p.priceChange24h >= 0 ? "positive number" : "negative number"}>{p.priceChange24h.toFixed(2)}%</td><td><a className="feed-link" href={p.url} target="_blank" rel="noreferrer">Pair <ExternalLink size={11}/></a></td></tr>)}
      {pairs.length===0&&<tr><td colSpan="7">{loading ? "Loading live pair observations…" : "No pair data returned. Check feed status above."}</td></tr>}
    </tbody></table></div>
    <div className="panel-foot"><span>Source: DexScreener public API · BNB Chain USDT pairs</span><span><Wifi size={11} style={{display:"inline",verticalAlign:"-2px"}}/> LIVE READ-ONLY OBSERVATIONS — NOT EXECUTABLE QUOTES</span></div>
    <div className="venus-feed-note"><b>Connection status:</b> {rpcStatus ? `BSC RPC connected to chain 56; latest observed block ${rpcStatus.blockNumber.toLocaleString()}.` : "BSC RPC not connected."} <b>Venus data:</b> {venus ? "Public API responded. Indexed lending markets and pool metadata are available to the protocol monitor." : "Waiting for public API response."} Indexed data may lag the chain; verify contract state by RPC before execution. <a href="https://api.venus.io" target="_blank" rel="noreferrer">API <ExternalLink size={10}/></a> · <a href="https://docs-v4.venus.io/" target="_blank" rel="noreferrer">Docs <ExternalLink size={10}/></a></div>
  </section>;
}
