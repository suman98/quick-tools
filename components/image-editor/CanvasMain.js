import Link from "next/link";

/* Center column: topbar, canvas viewport (working + overlay + grid canvases),
   zoom controls, rulers, and the status bar. */
export default function CanvasMain() {
  return (
    <main className="main">
      <div className="topbar">
        <div className="brand">
          <div className="logo">🖼️</div>
          <div>
            <h1>Unified Studio</h1>
            <p id="topSubtitle">Layers, masks, adjustments, AI edits, export presets</p>
          </div>
        </div>
        <div className="top-actions">
          <Link className="btn small" href="/">← Tools</Link>
          <div className="pill"><span className="dot" id="apiDot"></span><span id="apiStatus">Ready</span></div>
          <button className="btn small" id="cmdBtn">⌘K <span className="kbd">Commands</span></button>
        </div>
      </div>

      <div className="canvas-viewport" id="viewport">
        <div className="canvas-stage" id="stage">
          <canvas id="canvas"></canvas>
          <canvas className="overlay-canvas" id="overlay"></canvas>
          <canvas className="grid-overlay" id="gridOverlay"></canvas>
        </div>

        <div className="zoom-controls">
          <button className="btn" id="zoomOutBtn">−</button>
          <span className="zoom-readout" id="zoomReadout">100%</span>
          <button className="btn" id="zoomInBtn">+</button>
          <button className="btn" id="zoomFitBtn">Fit</button>
        </div>

        <canvas className="ruler-top" id="rulerTop" height="16"></canvas>
        <canvas className="ruler-left" id="rulerLeft" width="16"></canvas>
      </div>

      <div className="statusbar">
        <div className="group">
          <span id="fileStatus">No image loaded</span>
          <span className="sep">·</span>
          <span id="imageInfo">—</span>
          <span className="sep">·</span>
          <span id="layerInfo">—</span>
        </div>
        <div className="group">
          <span id="toolInfo">Tool: Move</span>
          <span className="sep">·</span>
          <span id="cursorInfo">—</span>
          <span className="sep">·</span>
          <span id="zoomInfo">100%</span>
        </div>
      </div>
    </main>
  );
}
