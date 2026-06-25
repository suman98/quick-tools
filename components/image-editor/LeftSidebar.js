/*
 * Left sidebar: tabbed control panels (Tools / Layers / Adjust / AI / Export).
 * Markup mirrors the original ids & class names so the imperative engine can
 * bind to it. Inputs use defaultValue/defaultChecked because the engine owns
 * their values.
 */
export default function LeftSidebar() {
  return (
    <aside className="sidebar-left">
      <div className="topbar" style={{ padding: "12px 14px" }}>
        <div className="brand">
          <div className="logo">✨</div>
          <div>
            <h1>Studio</h1>
            <p>Manual + AI editor</p>
          </div>
        </div>
      </div>

      <div className="tabs">
        <button className="tab-btn active" data-tab="tools">Tools</button>
        <button className="tab-btn" data-tab="layers">Layers</button>
        <button className="tab-btn" data-tab="adjust">Adjust</button>
        <button className="tab-btn" data-tab="ai">AI</button>
        <button className="tab-btn" data-tab="export">Export</button>
      </div>

      <div className="panel-scroll">
        {/* Tools panel */}
        <div className="panel active" data-panel="tools">
          <div id="cropApplyBar" style={{ display: "none", padding: "10px 14px" }}>
            <button className="btn ok full" id="applyCropBtn" style={{ width: "100%", fontWeight: 600 }}>✂ Apply Crop</button>
          </div>
          <div className="section">
            <h2>File</h2>
            <div className="grid-2">
              <button className="btn primary" id="openBtn">📁 Open</button>
              <button className="btn" id="pasteBtn">📋 Paste</button>
              <button className="btn" id="saveBtn">💾 Save</button>
              <button className="btn" id="saveAsBtn">💾 Save As</button>
              <button className="btn" id="downloadBtn">⬇ Download</button>
              <button className="btn danger" id="resetBtn">↺ Reset</button>
            </div>
            <input type="file" id="fileInput" accept="image/*" />
          </div>

          <div className="section">
            <h2>Tools</h2>
            <div className="tool-grid" id="toolGrid">
              <button className="tool-btn active" data-tool="move"><span className="ic">✥</span>Move<span className="kbd">V</span></button>
              <button className="tool-btn" data-tool="draw"><span className="ic">✎</span>Draw<span className="kbd">B</span></button>
              <button className="tool-btn" data-tool="erase"><span className="ic">⌫</span>Erase<span className="kbd">E</span></button>
              <button className="tool-btn" data-tool="rect"><span className="ic">▭</span>Rect<span className="kbd">R</span></button>
              <button className="tool-btn" data-tool="ellipse"><span className="ic">◯</span>Ellipse<span className="kbd">O</span></button>
              <button className="tool-btn" data-tool="arrow"><span className="ic">➜</span>Arrow<span className="kbd">A</span></button>
              <button className="tool-btn" data-tool="text"><span className="ic">T</span>Text<span className="kbd">T</span></button>
              <button className="tool-btn" data-tool="crop"><span className="ic">⌗</span>Crop<span className="kbd">C</span></button>
              <button className="tool-btn" data-tool="redact"><span className="ic">█</span>Redact<span className="kbd">X</span></button>
              <button className="tool-btn" data-tool="mask"><span className="ic">◐</span>Mask<span className="kbd">M</span></button>
              <button className="tool-btn" data-tool="eyedrop"><span className="ic">◉</span>Pick<span className="kbd">I</span></button>
              <button className="tool-btn" data-tool="pan"><span className="ic">✋</span>Pan<span className="kbd">H</span></button>
            </div>
          </div>

          <div className="section">
            <h2>Brush &amp; Style</h2>
            <div className="grid-2">
              <div>
                <label className="label">Color</label>
                <input type="color" id="colorInput" defaultValue="#ff3b30" />
              </div>
              <div>
                <label className="label">Brush size</label>
                <div className="range-row">
                  <input type="range" id="sizeRange" min="1" max="160" defaultValue="8" />
                  <input type="number" id="sizeNum" min="1" max="500" defaultValue="8" />
                </div>
              </div>
            </div>

            <div className="range-row">
              <span className="label">Hardness</span>
              <input type="number" id="hardnessNum" min="0" max="100" defaultValue="90" />
              <input type="range" id="hardnessRange" min="0" max="100" defaultValue="90" />
            </div>

            <div className="range-row">
              <span className="label">Opacity</span>
              <input type="number" id="opacityNum" min="1" max="100" defaultValue="100" />
              <input type="range" id="opacityRange" min="1" max="100" defaultValue="100" />
            </div>

            <div className="grid-2" style={{ marginTop: 8 }}>
              <label className="label"><input type="checkbox" id="fillShape" /> Fill shapes</label>
              <label className="label"><input type="checkbox" id="aspectLock" /> Lock aspect</label>
            </div>

            <div className="divider"></div>

            <label className="label">Text</label>
            <div className="grid-2">
              <input type="text" id="textInput" defaultValue="Annotation" placeholder="Type text..." />
              <input type="number" id="fontSizeInput" min="8" max="400" defaultValue="36" />
            </div>
            <select id="fontWeight" style={{ marginTop: 6 }} defaultValue="700">
              <option value="400">Regular</option>
              <option value="600">Semibold</option>
              <option value="700">Bold</option>
              <option value="900">Black</option>
            </select>
          </div>

          <div className="section">
            <h2>History <span className="count" id="histCount">0 / 0</span></h2>
            <div className="history-list" id="historyList"></div>
            <div className="grid-2" style={{ marginTop: 8 }}>
              <button className="btn small" id="undoBtn">↶ Undo <span className="kbd">⌘Z</span></button>
              <button className="btn small" id="redoBtn">↷ Redo <span className="kbd">⇧⌘Z</span></button>
            </div>
          </div>

          <div className="section">
            <h2>View &amp; Actions</h2>
            <div className="grid-2">
              <button className="btn small" id="toggleGrid">⊞ Grid</button>
              <button className="btn small" id="toggleRulers">⎍ Rulers</button>
              <button className="btn small" id="fitBtn">⤢ Fit</button>
              <button className="btn small" id="zoom100Btn">1:1</button>
<button className="btn small" id="rotateLeftBtn">↺ Rotate L</button>
              <button className="btn small" id="rotateRightBtn">↻ Rotate R</button>
              <button className="btn small" id="clearMaskBtn">Clear mask</button>
              <button className="btn small" id="flattenBtn">Flatten</button>
              <button className="btn small" id="cmdOpenBtn">Commands</button>
            </div>
          </div>
        </div>

        {/* Layers panel */}
        <div className="panel" data-panel="layers">
          <div className="section">
            <h2>Layers <span className="count" id="layerCount">0</span></h2>
            <div className="layer-list" id="layerList"></div>
            <div className="grid-3" style={{ marginTop: 8 }}>
              <button className="btn small" id="addLayerBtn">+ Add</button>
              <button className="btn small" id="dupLayerBtn">⧉ Dupe</button>
              <button className="btn small danger" id="delLayerBtn">🗑 Delete</button>
              <button className="btn small" id="upLayerBtn">↑ Up</button>
              <button className="btn small" id="downLayerBtn">↓ Down</button>
              <button className="btn small" id="mergeDownBtn">⤵ Merge</button>
            </div>
          </div>

          <div className="section">
            <h2>Active Layer</h2>
            <label className="label">Name</label>
            <input type="text" id="layerName" />
            <div className="range-row" style={{ marginTop: 8 }}>
              <span className="label">Opacity</span>
              <input type="number" id="layerOpacity" min="0" max="100" defaultValue="100" />
              <input type="range" id="layerOpacityRange" min="0" max="100" defaultValue="100" />
            </div>
            <label className="label">Blend mode</label>
            <select id="layerBlend" defaultValue="source-over">
              <option value="source-over">Normal</option>
              <option value="multiply">Multiply</option>
              <option value="screen">Screen</option>
              <option value="overlay">Overlay</option>
              <option value="darken">Darken</option>
              <option value="lighten">Lighten</option>
              <option value="color-dodge">Color Dodge</option>
              <option value="color-burn">Color Burn</option>
              <option value="hard-light">Hard Light</option>
              <option value="soft-light">Soft Light</option>
              <option value="difference">Difference</option>
              <option value="exclusion">Exclusion</option>
              <option value="hue">Hue</option>
              <option value="saturation">Saturation</option>
              <option value="color">Color</option>
              <option value="luminosity">Luminosity</option>
            </select>
          </div>
        </div>

        {/* Adjust panel */}
        <div className="panel" data-panel="adjust">
          <div className="section">
            <h2>Adjustments <span className="count">per layer</span></h2>
            <p className="muted" style={{ marginTop: -4 }}>Live, non-destructive CSS filters. Vignette and grain bake/export.</p>
            <div id="adjustSliders"></div>
            <div className="grid-2" style={{ marginTop: 8 }}>
              <button className="btn small" id="resetAdjBtn">Reset all</button>
              <button className="btn small ok" id="bakeAdjBtn">Bake into layer</button>
            </div>
          </div>

          <div className="section">
            <h2>Presets</h2>
            <div className="chips" id="presetChips"></div>
          </div>
        </div>

        {/* AI panel */}
        <div className="panel" data-panel="ai">
          <div className="section">
            <h2>xAI Grok Imagine</h2>

            <label className="label">Request mode</label>
            <select id="aiMode" defaultValue="proxy">
              <option value="proxy">Proxy / same-origin recommended</option>
              <option value="direct">Direct browser request</option>
            </select>

            <label className="label" style={{ marginTop: 8 }}>API Key</label>
            <input type="password" id="apiKey" placeholder="xai-... or leave blank if server uses XAI_API_KEY" />
            <div className="grid-2" style={{ marginTop: 6 }}>
              <button className="btn small" id="saveKeyBtn">Save locally</button>
              <button className="btn small danger" id="clearKeyBtn">Clear</button>
            </div>

            <div className="divider"></div>

            <label className="label">Provider endpoint</label>
            <input type="text" id="aiEndpoint" defaultValue="https://api.x.ai/v1/images/edits" />

            <label className="label" style={{ marginTop: 8 }}>Model</label>
            <input type="text" id="aiModel" defaultValue="grok-imagine-image-quality" />

            <p className="muted" style={{ marginTop: 8 }}>
              If direct mode fails with “Failed to fetch”, use Proxy mode (routes through the bundled <code>/api/xai</code> route).
            </p>
          </div>

          <div className="section">
            <h2>Prompt</h2>
            <textarea id="aiPrompt" placeholder="Describe the edit. If using a mask, describe what should change inside the painted area."></textarea>
            <div className="chips" style={{ marginTop: 8 }} id="promptChips"></div>

            <div className="divider"></div>

            <div className="grid-2">
              <div>
                <label className="label">Variations</label>
                <select id="aiN" defaultValue="1">
                  <option value="1">1</option>
                  <option value="2">2</option>
                  <option value="3">3</option>
                  <option value="4">4</option>
                </select>
              </div>
              <div>
                <label className="label">Response</label>
                <select id="aiFmt" defaultValue="b64_json">
                  <option value="b64_json">Base64 recommended</option>
                  <option value="url">URL</option>
                  <option value="auto">Auto / omit field</option>
                </select>
              </div>
            </div>

            <label className="label" style={{ marginTop: 8 }}>
              <input type="checkbox" id="useMask" defaultChecked />
              Use painted mask. Painted area is sent as transparent edit area.
            </label>

            <button className="btn primary full" id="aiEditBtn" style={{ marginTop: 8 }}>✨ Run AI Edit</button>
            <div className="progress" id="aiProgress" style={{ display: "none" }}><div className="bar"></div></div>
          </div>

          <div className="section">
            <h2>Results</h2>
            <div id="aiResults" className="ai-results grid-1">
              <p className="muted" style={{ textAlign: "center", padding: "20px 0" }}>No results yet.</p>
            </div>
            <div className="grid-2" style={{ marginTop: 8 }}>
              <button className="btn small" id="compareBtn">Compare</button>
              <button className="btn small" id="adoptResultBtn">Adopt selected</button>
            </div>
          </div>

          <div className="section">
            <h2>Prompt Library</h2>
            <div id="promptHistory"></div>
            <p className="muted" style={{ marginTop: 6 }}>Star to pin. Click text to reuse. Stored locally.</p>
          </div>
        </div>

        {/* Export panel */}
        <div className="panel" data-panel="export">
          <div className="section">
            <h2>Canvas Size</h2>
            <div className="chips" id="sizeChips"></div>
            <div className="grid-2" style={{ marginTop: 8 }}>
              <div>
                <label className="label">Width</label>
                <input type="number" id="exportW" min="1" defaultValue="1200" />
              </div>
              <div>
                <label className="label">Height</label>
                <input type="number" id="exportH" min="1" defaultValue="800" />
              </div>
            </div>
            <label className="label" style={{ marginTop: 8 }}>
              <input type="checkbox" id="exportKeepRatio" defaultChecked /> Maintain aspect ratio
            </label>
          </div>

          <div className="section">
            <h2>Format</h2>
            <select id="exportFmt" defaultValue="image/png">
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPEG</option>
              <option value="image/webp">WebP</option>
            </select>
            <div className="range-row" style={{ marginTop: 8 }}>
              <span className="label">Quality</span>
              <input type="number" id="exportQ" min="10" max="100" defaultValue="92" />
              <input type="range" id="exportQRange" min="10" max="100" defaultValue="92" />
            </div>
          </div>

          <div className="section">
            <h2>Actions</h2>
            <div className="col">
              <button className="btn primary" id="exportDownloadBtn">⬇ Download export</button>
              <button className="btn" id="exportCopyBtn">📋 Copy PNG to clipboard</button>
              <button className="btn" id="exportApplyBtn">Apply size to canvas</button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
