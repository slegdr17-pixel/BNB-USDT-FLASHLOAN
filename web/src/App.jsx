import React, { useEffect, useMemo, useState } from "react";
import LiveDataPanel from "./LiveDataPanel";
import ProviderBridgePanel from "./ProviderBridgePanel";
import MarketChart from "./MarketChart";
import "./bridge/loadAdapters";
import { Activity, ArrowDownUp, ArrowLeftRight, ArrowUpRight, Bell, ChevronDown, CircleHelp, Cpu, Gauge, Layers3, LockKeyhole, Menu, Radio, RefreshCw, Search, Settings2, ShieldCheck, SlidersHorizontal, Wallet, X, Zap } from "lucide-react";

const nav = [
  ["Overview", Gauge], ["Arbitrage scanner", Search], ["Flash loans", Zap],
  ["Execution lab", Cpu], ["Activity", Activity]
];
const money = n => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const price = n => new Intl.NumberFormat("en-US",{style:"decimal",maximumFractionDigits:n < 1 ? 8 : 2}).format(n || 0);

export default function App(){
  const [active,setActive]=useState("Overview"),[livePairs,setLivePairs]=useState([]),[rpcStatus,setRpcStatus]=useState(null),[amount,setAmount]=useState("100000"),[fee,setFee]=useState("0.05"),[edge,setEdge]=useState("0.30"),[cost,setCost]=useState("0.04"),[ran,setRan]=useState(false),[mobile,setMobile]=useState(false),[toast,setToast]=useState(""),[wallet,setWallet]=useState(null),[walletBusy,setWalletBusy]=useState(false);
  const BSC_CHAIN_ID = "0x38";
  async function syncWallet(){
    if(!window.ethereum) return setWallet(null);
    const accounts=await window.ethereum.request({method:"eth_accounts"});
    if(!accounts?.length){setWallet(null);return;}
    const [chainId,balanceHex]=await Promise.all([
      window.ethereum.request({method:"eth_chainId"}),
      window.ethereum.request({method:"eth_getBalance",params:[accounts[0],"latest"]})
    ]);
    setWallet({address:accounts[0],chainId,balance:Number(BigInt(balanceHex))/1e18});
  }
  async function connectWallet(){
    if(!window.ethereum){notify("MetaMask not detected. Install or unlock the browser wallet, then reload.");return;}
    setWalletBusy(true);
    try{
      const accounts=await window.ethereum.request({method:"eth_requestAccounts"});
      if(!accounts?.length) return;
      const chainId=await window.ethereum.request({method:"eth_chainId"});
      if(chainId!==BSC_CHAIN_ID){
        try{await window.ethereum.request({method:"wallet_switchEthereumChain",params:[{chainId:BSC_CHAIN_ID}]});}
        catch(error){
          if(error.code===4902) await window.ethereum.request({method:"wallet_addEthereumChain",params:[{chainId:BSC_CHAIN_ID,chainName:"BNB Smart Chain",nativeCurrency:{name:"BNB",symbol:"BNB",decimals:18},rpcUrls:["https://bsc-dataseed.binance.org/"],blockExplorerUrls:["https://bscscan.com/"]}]});
          else throw error;
        }
      }
      await syncWallet();
      notify("Wallet connected. Address and BNB balance loaded. No transaction was sent.");
    }catch(error){notify(error.code===4001?"Wallet connection was rejected.":(error.message||"Wallet connection failed."));}
    finally{setWalletBusy(false);}
  }
  useEffect(()=>{
    if(!window.ethereum) return;
    const refresh=()=>syncWallet().catch(()=>setWallet(null));
    window.ethereum.on?.("accountsChanged",refresh);
    window.ethereum.on?.("chainChanged",refresh);
    refresh();
    return ()=>{window.ethereum.removeListener?.("accountsChanged",refresh);window.ethereum.removeListener?.("chainChanged",refresh);};
  },[]);
  const calc=useMemo(()=>{const p=Math.max(0,Number(amount)||0),g=p*(Number(edge)||0)/100,f=p*(Number(fee)||0)/100,c=p*(Number(cost)||0)/100;return {gross:g,fee:f,cost:c,net:g-f-c};},[amount,fee,edge,cost]);
  function notify(s){setToast(s);window.setTimeout(()=>setToast(""),3200);}
  const navButtons=nav.map(([label,Icon])=><button key={label} className={"nav-item "+(active===label?"active":"")} onClick={()=>{setActive(label);setMobile(false);}}><Icon size={17}/><span>{label}</span>{label==="Arbitrage scanner"&&<i className="nav-count">03</i>}</button>);
  return <div className="app-shell">
    <aside className={"sidebar "+(mobile?"sidebar-open":"")}>
      <div className="brand"><div className="brand-mark"><Layers3 size={19}/></div><div><div className="brand-name">OBSIDIAN<span> / </span>FL</div><div className="brand-sub">LIQUIDITY TERMINAL</div></div><button className="mobile-close icon-btn" onClick={()=>setMobile(false)}><X size={18}/></button></div>
      <div className="workspace-label">WORKSPACE</div><div className="network-card"><i className="network-dot"/><div><b>BNB Smart Chain</b><small>Chain ID · 56</small></div><ChevronDown size={14} className="muted-icon"/></div>
      <div className="nav-label">TERMINAL</div><nav>{navButtons}</nav>
      <div className="nav-label lower-label">PREFERENCES</div><button className="nav-item" onClick={()=>notify("Settings will be available after provider configuration.")}><Settings2 size={17}/>Settings</button><button className="nav-item" onClick={()=>notify("Documentation is being prepared.")}><CircleHelp size={17}/>Documentation</button>
      <div className="sidebar-bottom"><div className="security-mini"><ShieldCheck size={16}/>Read-only data environment<i/></div><div className="profile"><div className="avatar">O</div><div><b>Operator</b><small>Local workspace</small></div><span className="more-dots">···</span></div></div>
    </aside>
    {mobile&&<button className="scrim" onClick={()=>setMobile(false)}/>}
    <main className="main">
      <header className="topbar"><div className="top-left"><button className="mobile-menu icon-btn" onClick={()=>setMobile(true)}><Menu size={19}/></button><span className="breadcrumb">TERMINAL</span><span className="crumb-slash">/</span><b>{active.toUpperCase()}</b></div><div className="top-actions"><div className="live-pill"><span/>READ-ONLY MODE</div><button className="icon-btn notification" onClick={()=>notify("No new alerts.")}><Bell size={17}/></button><div className="wallet-connect-wrap">{wallet&&<span className={"wallet-balance "+(wallet.chainId===BSC_CHAIN_ID?"":"wrong-chain")}>{wallet.balance.toFixed(4)} BNB</span>}<button className={"connect-btn "+(wallet?"wallet-connected":"")} onClick={connectWallet} disabled={walletBusy}><Wallet size={15}/>{walletBusy?"Connecting…":wallet?wallet.address.slice(0,6)+"…"+wallet.address.slice(-4):"Connect wallet"}</button></div></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow"><i/>BNB CHAIN · LIVE DATA / READ-ONLY</div><h1>{active==="Overview"?"Liquidity overview":active}</h1><p>Monitor routes, model flash-loan economics, and prepare your execution workflow.</p></div><div className="heading-right"><div className="updated"><i/>PUBLIC MARKET FEED</div><button className="outline-btn" onClick={()=>notify("Refreshing live market and BSC RPC data.")}><RefreshCw size={14}/>Refresh</button></div></div>
        <div className="notice"><div className="notice-icon"><LockKeyhole size={16}/></div><div><b>Extensible provider bridge ready</b><span>Add any compatible lender through its protocol-specific adapter. Real borrowing remains disabled until that adapter is implemented and verified.</span></div><label>ADAPTER REQUIRED</label></div>
        <div style={{marginBottom:22}}><LiveDataPanel onData={setLivePairs} onRpcStatus={setRpcStatus} /></div>
        <div style={{marginBottom:22}}><MarketChart pairs={livePairs} /></div>
        <div style={{marginBottom:22}}><ProviderBridgePanel /></div>
        <section className="metric-grid"><Metric label="AVAILABLE LIQUIDITY" value="—" detail="Provider connection required" icon={Layers3}/><Metric label="ROUTES MONITORED" value={String(livePairs.length).padStart(2,"0")} detail="Live indexed BNB Chain pairs" icon={ArrowLeftRight}/><Metric label="MANUAL MODEL RESULT" value={ran?money(calc.net):"—"} detail={ran?"Not connected to live execution":"No estimate calculated"} icon={Activity}/><Metric label="NETWORK STATUS" value={rpcStatus ? "CONNECTED" : "CHECKING"} detail={rpcStatus ? `BSC · block ${rpcStatus.blockNumber.toLocaleString()}` : "Waiting for BSC RPC response"} icon={Radio} status/></section>
        <div className="section-row"><div><div className="section-kicker">MARKET INTELLIGENCE</div><h2>Arbitrage watchlist</h2></div><button className="text-btn" onClick={()=>setActive("Arbitrage scanner")}>Open scanner <ArrowUpRight size={14}/></button></div>
        <section className="panel market-panel"><div className="panel-top"><div><b>Live cross-venue market watchlist</b><small>Indexed BNB Chain observations · indicative, not executable quotes</small></div><div className="panel-tools"><i/>LIVE INDEX <button className="icon-btn" onClick={()=>notify("Market feed refreshes automatically every 30 seconds.")}><RefreshCw size={14}/></button></div></div><div className="table-wrap"><table><thead><tr><th>MARKET</th><th>VENUE</th><th>PRICE USD</th><th>LIQUIDITY</th><th>24H VOLUME</th><th>24H CHANGE</th><th>PAIR</th></tr></thead><tbody>{livePairs.slice(0,8).map(p=><tr key={p.pairAddress}><td className="pair-cell">{p.base} / {p.quote}</td><td>{p.dexId}</td><td className="number">{price(p.priceUsd)}</td><td className="number">{money(p.liquidityUsd)}</td><td className="number">{money(p.volume24h)}</td><td className={(p.priceChange24h>=0?"positive":"negative")+" number"}>{p.priceChange24h.toFixed(2)}%</td><td><a className="feed-link" href={p.url} target="_blank" rel="noreferrer">View ↗</a></td></tr>)}{livePairs.length===0&&<tr><td colSpan="7">Waiting for live market feed. Check feed status above.</td></tr>}</tbody></table></div><div className="panel-foot"><span>Source: DexScreener public BNB Chain token-pair index.</span><span>{livePairs.length} PAIRS INDEXED <i>/</i> AUTO-REFRESH 30S</span></div></section>
        <div className="lower-grid">
          <section className="panel calculator"><div className="panel-top"><div><b>Fee & edge calculator</b><small>Manual estimates only · not connected to execution</small></div><span className="sim-tag">MANUAL MODEL</span></div>
            <Field label="LOAN PRINCIPAL" suffix="USDT"><div className="amount-input"><span>$</span><input value={amount} onChange={e=>{setAmount(e.target.value);setRan(false);}} inputMode="decimal"/><span className="currency">USDT</span></div></Field>
            <div className="field-grid"><Field label="GROSS EDGE"><div className="small-input"><input value={edge} onChange={e=>{setEdge(e.target.value);setRan(false);}} inputMode="decimal"/><span>%</span></div></Field><Field label="PROVIDER FEE"><div className="small-input"><input value={fee} onChange={e=>{setFee(e.target.value);setRan(false);}} inputMode="decimal"/><span>%</span></div></Field><Field label="OTHER COSTS"><div className="small-input"><input value={cost} onChange={e=>{setCost(e.target.value);setRan(false);}} inputMode="decimal"/><span>%</span></div></Field></div>
            <button className="primary-btn" onClick={()=>{setRan(true);notify("Manual estimate calculated. No wallet or transaction used.");}}><Zap size={15}/>Calculate estimate</button><p className="micro-copy">Manual inputs only. Not a live opportunity calculation; actual router quotes, lender fees, gas and slippage are not connected.</p>
          </section>
          <section className="panel breakdown"><div className="panel-top"><div><b>Profit breakdown</b><small>Estimated transaction economics</small></div><SlidersHorizontal size={16} className="muted-icon"/></div><div className="breakdown-list"><BreakRow label="Gross trading profit" value={money(calc.gross)} positive/><BreakRow label="Flash-loan fee" value={"−"+money(calc.fee)}/><BreakRow label="Gas & other costs" value={"−"+money(calc.cost)}/></div><div className="net-box"><div><span>MODELLED NET RESULT</span><strong className={calc.net<0?"negative":""}>{money(calc.net)}</strong></div><div className="net-icon"><ArrowDownUp size={17}/></div></div><div className="provider-status"><div className="provider-symbol"><Layers3 size={17}/></div><div><b>Lending provider</b><small>Awaiting your provider selection</small></div><span className="pending-tag">PENDING</span></div></section>
        </div>
        <footer className="footer"><span>OBSIDIAN FL <i>·</i> BUILD 0.2.0</span><span><ShieldCheck size={13}/>READ-ONLY MARKET DATA <i>·</i> NO TRANSACTION SIGNING</span></footer>
      </div>
    </main>
    {toast&&<div className="toast"><ShieldCheck size={16}/>{toast}</div>}
  </div>;
}
function Metric({label,value,detail,icon:Icon,status}){return <div className="metric-card"><div className="metric-head"><span>{label}</span><Icon size={16}/></div><div className={"metric-value "+(status?"status-off":"")}>{value}</div><div className="metric-detail">{status&&<i/>}{detail}</div></div>;}
function Field({label,suffix,children}){return <div className="form-field"><label>{label}{suffix&&<span>{suffix}</span>}</label>{children}</div>;}
function BreakRow({label,value,positive}){return <div className="break-row"><span>{label}</span><b className={positive?"positive":""}>{value}</b></div>;}
