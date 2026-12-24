import React, { useCallback, useEffect, useState } from "react";
import { Activity, ExternalLink, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { fetchBscDexMarkets, fetchVenusMarkets } from "./data/liveMarketData";

const usd = (n) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: n >= 1e6 ? "compact" : "standard", maximumFractionDigits: n >= 100 ? 2 : 6 }).format(n || 0);

export default function LiveDataPanel({ onData }) {
  const [pairs, setPairs] = useState([]);
  const [venus, setVenus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updated, setUpdated] = useState(null);
  const [errors, setErrors] = useState([]);
  const refresh = useCallback(async () => {
    setLoading(true);
    const outcomes = await Promise.allSettled([fetchBscDexMarkets(), fetchVenusMarkets()]);
    const nextErrors = [];
    if (outcomes[0].status === "fulfilled") { setPairs(outcomes[0].value); onData?.(outcomes[0].value); }
    else nextErrors.push("DEX market feed: " + outcomes[0].reason.message);
    if (outcomes[1].status === "fulfilled") setVenus(outcomes[1].value);
    else nextErrors.push("Venus API: " + outcomes[1].reason.message);
    setErrors(nextErrors);
    setUpdated(new Date());
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 30000); return () => window.clearInterval(timer); }, [refresh]);

  return <section className="panel live-data-panel">
    <div className="panel-top"><div><b><Activity size={14} style={{display:"inline",verticalAlign:"-2px",marginRight:7}}/>Live BNB Chain market data</b><small>Public indexed feeds · auto-refresh every 30 seconds</small></div><div className="panel-tools"><span className="feed-live"><i/>{loading ? "SYNCING" : errors.length ? "PARTIAL" : "LIVE FEED"}</span><button className="icon-btn" onClick={refresh} aria-label="Refresh live feeds"><RefreshCw size={14}/></button></div></div>
    {errors.length > 0 && <div className="feed-warning">{errors.map(e=><div key={e}>{e}</div>)}</div>}
    <div className="feed-summary"><div><span>DEX PAIRS INDEXED</span><strong>{pairs.length || "—"}</strong></div><div><span>VENUS MARKETS API</span><strong>{venus ? "CONNECTED" : "—"}</strong></div><div><span>LAST OBSERVED</span><strong>{updated ? updated.toLocaleTimeString() : "—"}</strong></div></div>
    <div className="table-wrap"><table><thead><tr><th>PAIR</th><th>VENUE</th><th>PRICE USD</th><th>LIQUIDITY</th><th>24H VOLUME</th><th>24H CHANGE</th><th>FEED</th></tr></thead><tbody>
      {pairs.map(p=><tr key={p.pairAddress}><td className="pair-cell">{p.base} / {p.quote}</td><td>{p.dexId}</td><td className="number">{usd(p.priceUsd)}</td><td className="number">{usd(p.liquidityUsd)}</td><td className="number">{usd(p.volume24h)}</td><td className={p.priceChange24h >= 0 ? "positive number" : "negative number"}>{p.priceChange24h.toFixed(2)}%</td><td><a className="feed-link" href={p.url} target="_blank" rel="noreferrer">Pair <ExternalLink size={11}/></a></td></tr>)}
      {pairs.length===0&&<tr><td colSpan="7">{loading ? "Loading live pair observations…" : "No pair data returned. Check feed status above."}</td></tr>}
    </tbody></table></div>
    <div className="panel-foot"><span>Source: DexScreener public API · BNB Chain USDT pairs</span><span><Wifi size={11} style={{display:"inline",verticalAlign:"-2px"}}/> INDICATIVE DATA — NOT EXECUTABLE QUOTES</span></div>
    <div className="venus-feed-note"><b>Venus data:</b> {venus ? "Public API responded. Indexed lending markets and pool metadata are available to the protocol monitor." : "Waiting for public API response."} Indexed data may lag the chain; verify contract state by RPC before execution. <a href="https://api.venus.io" target="_blank" rel="noreferrer">API <ExternalLink size={10}/></a> · <a href="https://docs-v4.venus.io/" target="_blank" rel="noreferrer">Docs <ExternalLink size={10}/></a></div>
  </section>;
}
