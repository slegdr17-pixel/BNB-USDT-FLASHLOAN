import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

class AppErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("OBSIDIAN render failure:", error, info); }
  render() {
    if (this.state.error) return <main style={{minHeight:"100vh",background:"#090a0c",color:"#e8e9ec",padding:"32px",fontFamily:"system-ui"}}><h1 style={{color:"#d36a70"}}>OBSIDIAN — startup error</h1><p>The dashboard encountered a JavaScript error:</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#151719",border:"1px solid #34383d",padding:"16px",borderRadius:"8px",color:"#ffb6b6"}}>{String(this.state.error?.stack || this.state.error)}</pre><p>Send this screen so the exact issue can be fixed.</p></main>;
    return this.props.children;
  }
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<React.StrictMode><AppErrorBoundary><App /></AppErrorBoundary></React.StrictMode>);
