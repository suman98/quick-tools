/* Right sidebar: live composite preview + shortcut reference. */
export default function RightInspector() {
  return (
    <aside className="sidebar-right">
      <div className="topbar" style={{ padding: "12px 14px" }}>
        <div className="brand">
          <div>
            <h1>Inspector</h1>
            <p>Live readouts</p>
          </div>
        </div>
      </div>
      <div className="panel-scroll">
        <div className="section">
          <h2>Preview</h2>
          <canvas
            id="previewCanvas"
            style={{ width: "100%", borderRadius: 10, background: "#020617", border: "1px solid var(--border)" }}
          ></canvas>
          <p className="muted" style={{ marginTop: 6 }}>Live composite preview.</p>
        </div>
        <div className="section">
          <h2>Shortcuts</h2>
          <div className="col" style={{ gap: 4 }}>
            <div className="row between"><span>Undo</span><span className="kbd">⌘/Ctrl Z</span></div>
            <div className="row between"><span>Redo</span><span className="kbd">⇧⌘/Ctrl Z</span></div>
            <div className="row between"><span>Open</span><span className="kbd">⌘/Ctrl O</span></div>
            <div className="row between"><span>Save</span><span className="kbd">⌘/Ctrl S</span></div>
            <div className="row between"><span>Command palette</span><span className="kbd">⌘/Ctrl K</span></div>
            <div className="row between"><span>Duplicate layer</span><span className="kbd">⌘/Ctrl J</span></div>
            <div className="row between"><span>Fit canvas</span><span className="kbd">⌘/Ctrl 0</span></div>
            <div className="row between"><span>100%</span><span className="kbd">⌘/Ctrl 1</span></div>
            <div className="row between"><span>Apply crop</span><span className="kbd">Enter</span></div>
            <div className="row between"><span>Space + drag</span><span>Pan</span></div>
            <div className="row between"><span>Wheel</span><span>Zoom</span></div>
          </div>
        </div>
      </div>
    </aside>
  );
}
