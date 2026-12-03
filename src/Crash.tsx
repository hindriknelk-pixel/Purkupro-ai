import React from "react";

/** If a screen crashes, show a way back instead of a blank black screen. */
export class Crash extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidCatch(err: Error) { console.error(err); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div style={{ padding: "48px 20px", maxWidth: 480, margin: "0 auto", fontFamily: "system-ui, sans-serif", color: "#f3f2ea", background: "#111", minHeight: "100svh" }}>
        <h1 style={{ fontSize: 24 }}>Midagi läks valesti · Jokin meni vikaan · Something went wrong</h1>
        <p style={{ opacity: 0.7, fontSize: 14 }}>{this.state.err.message}</p>
        <button onClick={() => location.assign("/")} style={{ width: "100%", padding: 16, fontSize: 18, fontWeight: 700, border: 0, borderRadius: 12, background: "#F2E234", color: "#111", marginTop: 16 }}>↻ PurkuPro</button>
      </div>
    );
  }
}
