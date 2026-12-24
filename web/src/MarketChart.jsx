import React, { useEffect, useMemo, useRef, useState } from "react";
import { createChart } from "lightweight-charts";
import { BarChart3, RefreshCw } from "lucide-react";

const FRAMES = [
  { label: "1m", timeframe: "minute", aggregate: 1 },
  { label: "5m", timeframe: "minute", aggregate: 5 },
  { label: "15m", timeframe: "minute", aggregate: 15 },
  { label: "1H", timeframe: "hour", aggregate: 1 },
  { label: "4H", timeframe: "hour", aggregate: 4 },
  { label: "1D", timeframe: "day", aggregate: 1 }
];

async function loadCandles(poolAddress, frame) {
  const query = new URLSearchParams({
    aggregate: String(frame.aggregate),
    limit: "250",
    currency: "usd",
    token: "base"
  });
  const url = `https://api.geckoterminal.com/api/v2/networks/bsc/pools/${poolAddress}/ohlcv/${frame.timeframe}?${query}`;
  const response = await fetch(url, {
    headers: { accept: "application/json;version=20230203" }
  });
  if (!response.ok) throw new Error(`Candle feed returned HTTP ${response.status}`);
  const json = await response.json();
  const rows = json?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows)) throw new Error("No OHLCV candles returned for this pool");
  return rows.map(row => ({
    time: Number(row[0]),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    value: Number(row[5] || 0)
  })).filter(c => Number.isFinite(c.time) && c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0)
    .sort((a, b) => a.time - b.time)
    .filter((c, i, all) => i === 0 || c.time > all[i - 1].time);
}

export default function MarketChart({ pairs = [] }) {
  const hostRef = useRef(null);
  const tvHostRef = useRef(null);
  const chartRef = useRef(null);
  const candleRef = useRef(null);
  const volumeRef = useRef(null);
  const [selected, setSelected] = useState("");
  const [marketMode, setMarketMode] = useState("crypto");
  const [futuresSymbol, setFuturesSymbol] = useState("CME_MINI:NQ1!");
  const [frameLabel, setFrameLabel] = useState("5m");
  const [candles, setCandles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState(null);

  const chartPairs = useMemo(() => pairs.filter(p => p.pairAddress), [pairs]);
  const activePair = chartPairs.find(p => p.pairAddress === selected) || chartPairs[0] || null;
  const frame = FRAMES.find(f => f.label === frameLabel) || FRAMES[1];
  const tvInterval = ({ "1m": "1", "5m": "5", "15m": "15", "1H": "60", "4H": "240", "1D": "D" })[frameLabel] || "5";


  useEffect(() => {
    if (marketMode !== "futures" || !tvHostRef.current) return;
    const host = tvHostRef.current;
    host.innerHTML = "";
    const container = document.createElement("div");
    container.className = "tradingview-widget-container";
    container.style.width = "100%";
    container.style.height = "470px";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.width = "100%";
    widget.style.height = "calc(100% - 32px)";
    const script = document.createElement("script");
    script.type = "text/javascript";
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.async = true;
    script.textContent = JSON.stringify({
      autosize: true, symbol: futuresSymbol, interval: tvInterval,
      timezone: "Etc/UTC", theme: "dark", style: "1", locale: "en",
      allow_symbol_change: false, calendar: false,
      support_host: "https://www.tradingview.com"
    });
    container.appendChild(widget);
    container.appendChild(script);
    host.appendChild(container);
    return () => { host.innerHTML = ""; };
  }, [marketMode, futuresSymbol, tvInterval]);

  useEffect(() => {
    if (!hostRef.current) return;
    const chart = createChart(hostRef.current, {
      width: hostRef.current.clientWidth || 800,
      height: 390,
      layout: { background: { color: "#101316" }, textColor: "#89929c", fontFamily: "DM Mono, monospace" },
      grid: { vertLines: { color: "#1c2227" }, horzLines: { color: "#1c2227" } },
      rightPriceScale: { borderColor: "#293037" },
      timeScale: { borderColor: "#293037", timeVisible: true, secondsVisible: false },
      crosshair: { vertLine: { color: "#8e5960", width: 1, style: 2 }, horzLine: { color: "#8e5960", width: 1, style: 2 } },
      handleScroll: true,
      handleScale: true
    });
    chartRef.current = chart;
    candleRef.current = chart.addCandlestickSeries({
      upColor: "#70b394", downColor: "#d36f76",
      borderUpColor: "#70b394", borderDownColor: "#d36f76",
      wickUpColor: "#70b394", wickDownColor: "#d36f76",
      priceLineColor: "#bd777d"
    });
    volumeRef.current = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      lastValueVisible: false,
      priceLineVisible: false
    });
    chart.priceScale("").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    const resize = new ResizeObserver(entries => {
      const width = entries[0]?.contentRect?.width;
      if (width && chartRef.current) chartRef.current.applyOptions({ width });
    });
    resize.observe(hostRef.current);
    return () => {
      resize.disconnect();
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
      volumeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!activePair) {
      setCandles([]);
      setError("Waiting for BNB Chain market pairs before loading candles.");
      return;
    }
    let cancelled = false;
    let timer;
    const refresh = async () => {
      setLoading(true);
      try {
        const next = await loadCandles(activePair.pairAddress, frame);
        if (cancelled) return;
        if (!next.length) throw new Error("The selected pool has no candle history at this interval.");
        setCandles(next);
        setError("");
        setLastUpdated(new Date());
      } catch (err) {
        if (!cancelled) setError(err?.message || "Unable to load chart data.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    refresh();
    // GeckoTerminal's public endpoint is cached and rate-limited; refresh conservatively.
    timer = window.setInterval(refresh, 60000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [activePair?.pairAddress, frame.timeframe, frame.aggregate, marketMode]);

  useEffect(() => {
    if (!chartRef.current || !candleRef.current || !volumeRef.current || !candles.length) return;
    candleRef.current.setData(candles.map(c => ({
      time: c.time, open: c.open, high: c.high, low: c.low, close: c.close
    })));
    volumeRef.current.setData(candles.map(c => ({
      time: c.time, value: c.value,
      color: c.close >= c.open ? "rgba(112,179,148,.35)" : "rgba(211,111,118,.35)"
    })));
    chartRef.current.timeScale().fitContent();
  }, [candles]);

  return <section className="panel market-chart-panel">
    <div className="panel-top chart-panel-heading">
      <div><b><BarChart3 size={14} style={{display:"inline",verticalAlign:"-2px",marginRight:7}}/>Market chart</b>
        <small>{marketMode === "futures" ? "US index futures · TradingView embedded market chart" : "BNB Chain DEX pool · historical OHLCV candles · USD"}</small></div>
      <div className="chart-market-tabs" role="group" aria-label="Market type">
        <button className={marketMode === "crypto" ? "selected" : ""} onClick={() => setMarketMode("crypto")}>BNB CHAIN</button>
        <button className={marketMode === "futures" ? "selected" : ""} onClick={() => setMarketMode("futures")}>US FUTURES</button>
      </div>
      <div className="chart-status"><i className={error ? "chart-status-error" : ""}/>{marketMode === "futures" ? "TRADINGVIEW" : loading ? "LOADING" : error ? "FEED ISSUE" : "ON-CHAIN INDEX"}</div>
    </div>
    <div className="chart-toolbar">
      {marketMode === "crypto" && <select aria-label="Select market" value={activePair?.pairAddress || ""} onChange={e => setSelected(e.target.value)} disabled={!chartPairs.length}>
        {chartPairs.length ? chartPairs.map(p => <option key={p.pairAddress} value={p.pairAddress}>{p.base}/{p.quote} · {p.dexId}</option>) : <option value="">Waiting for markets…</option>}
      </select>}
      {marketMode === "futures" && <select aria-label="Select US futures contract" value={futuresSymbol} onChange={e => setFuturesSymbol(e.target.value)}>
        <option value="CME_MINI:NQ1!">NASDAQ 100 · NQ1!</option>
        <option value="CME_MINI:ES1!">S&amp;P 500 · ES1!</option>
      </select>}
      <div className="chart-frames">{FRAMES.map(f => <button key={f.label} className={frameLabel === f.label ? "selected" : ""} onClick={() => setFrameLabel(f.label)}>{f.label}</button>)}</div>
      <span className="chart-updated">{lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}</span>
    </div>
    <div className="chart-canvas" ref={hostRef} style={{ display: marketMode === "crypto" ? "block" : "none" }} /><div className="tradingview-futures-host" ref={tvHostRef} style={{ display: marketMode === "futures" ? "block" : "none" }} />
    {error && marketMode === "crypto" && <div className="chart-error">{error}</div>}
    <div className="panel-foot"><span>{marketMode === "futures" ? "Source: TradingView embedded chart · CME continuous futures" : "Source: GeckoTerminal public API · pool OHLCV"}</span><span>{marketMode === "futures" ? futuresSymbol + " · " + frameLabel : candles.length + " CANDLES / REFRESH 60S"}</span></div>
    <div className="chart-disclaimer">{marketMode === "futures" ? "TradingView-hosted chart for continuous CME futures symbols. Real-time exchange data availability and delay depend on TradingView and CME market-data entitlements; this embed does not provide a raw data API or brokerage execution." : "Indexed DEX candles, not TradingView exchange data or executable quotes. Public API is cached and rate-limited; verify current pool state and router quotes separately before any transaction."}</div>
  </section>;
}
