/*
 * Studio image editor engine.
 *
 * Ported from the original AI-image.html IIFE into a factory that operates on a
 * supplied root element instead of the global document. The behavior is kept
 * intact: selectors are scoped to `root`, and every window/document listener is
 * tracked so `destroy()` can tear them down when the React component unmounts.
 */
export function createStudioEditor(root) {
  const $ = (s, scope = root) => scope.querySelector(s);
  const $$ = (s, scope = root) => Array.from(scope.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10);

  // Tracked global listeners for cleanup on destroy.
  const tracked = [];
  const on = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    tracked.push(() => target.removeEventListener(type, fn, opts));
  };

  const canvas = $("#canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const overlay = $("#overlay");
  const octx = overlay.getContext("2d", { willReadFrequently: true });
  const gridOverlay = $("#gridOverlay");
  const gridCtx = gridOverlay.getContext("2d");
  const viewport = $("#viewport");
  const stage = $("#stage");
  const previewCanvas = $("#previewCanvas");
  const pctx = previewCanvas.getContext("2d");
  const fileInput = $("#fileInput");

  const ADJUSTMENTS = [
    { key: "exposure", label: "Exposure", min: -100, max: 100, def: 0 },
    { key: "brightness", label: "Brightness", min: -100, max: 100, def: 0 },
    { key: "contrast", label: "Contrast", min: -100, max: 100, def: 0 },
    { key: "saturation", label: "Saturation", min: -100, max: 100, def: 0 },
    { key: "hue", label: "Hue", min: -180, max: 180, def: 0 },
    { key: "blur", label: "Blur", min: 0, max: 24, def: 0 },
    { key: "vignette", label: "Vignette", min: 0, max: 100, def: 0 },
    { key: "grain", label: "Grain", min: 0, max: 100, def: 0 },
  ];

  const PRESETS = {
    Reset: {},
    Cinematic: { contrast: 20, saturation: -14, vignette: 28 },
    Noir: { saturation: -100, contrast: 32, vignette: 35 },
    Vintage: { saturation: -28, contrast: 10, vignette: 24, grain: 18 },
    Faded: { contrast: -16, saturation: -24, brightness: 8 },
    Vivid: { saturation: 42, contrast: 12, brightness: 4 },
    "B&W High": { saturation: -100, contrast: 26 },
    Matte: { contrast: -10, brightness: 6, saturation: -10 },
    "Soft Glow": { exposure: 10, brightness: 8, contrast: -8, blur: 1 },
  };

  const SIZE_PRESETS = [
    { label: "Original", w: 0, h: 0 },
    { label: "Square 1:1", w: 1080, h: 1080 },
    { label: "IG 4:5", w: 1080, h: 1350 },
    { label: "Story 9:16", w: 1080, h: 1920 },
    { label: "YT 16:9", w: 1920, h: 1080 },
    { label: "X Header", w: 1500, h: 500 },
    { label: "Thumb", w: 640, h: 360 },
  ];

  const PROMPT_STARTERS = [
    "Remove the background",
    "Replace the sky with dramatic sunset",
    "Make it cinematic with natural lighting",
    "Turn this into a watercolor painting",
    "Make the masked area realistic and seamless",
    "Remove the object inside the mask",
    "Enhance realism and details",
    "Cyberpunk neon style",
    "Studio portrait lighting",
    "Anime illustration style",
  ];

  const state = {
    w: 1200,
    h: 800,
    layers: [],
    activeId: null,
    fileName: "untitled.png",
    mimeType: "image/png",
    fileHandle: null,
    originalDataURL: null,

    tool: "move",
    zoom: 1,
    pan: { x: 0, y: 0 },
    showGrid: false,
    showRulers: false,
    spaceHeld: false,

    brush: { color: "#ff3b30", size: 8, hardness: 90, opacity: 100 },
    shape: { fill: false, aspectLock: false },
    text: { content: "Annotation", size: 36, weight: "700" },

    dragging: false,
    panning: false,
    start: { x: 0, y: 0 },
    last: { x: 0, y: 0 },
    moved: false,
    moveSnapshot: null,
    brushCtx: null,
    cropRect: null,
    maskLayer: null,

    ai: {
      results: [],
      selectedIndex: -1,
      promptHistory: [],
    },

    history: {
      entries: [],
      pointer: -1,
      max: 30,
      restoring: false,
    },
  };

  class Layer {
    constructor(name, w, h) {
      this.id = uid();
      this.name = name || "Layer";
      this.canvas = document.createElement("canvas");
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      this.visible = true;
      this.opacity = 1;
      this.blend = "source-over";
      this.adjustments = Object.fromEntries(ADJUSTMENTS.map((a) => [a.key, a.def]));
    }

    clear() {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    resize(w, h, scale = true) {
      const old = this.canvas;
      const next = document.createElement("canvas");
      next.width = w;
      next.height = h;
      const nctx = next.getContext("2d", { willReadFrequently: true });
      if (scale) nctx.drawImage(old, 0, 0, old.width, old.height, 0, 0, w, h);
      else nctx.drawImage(old, 0, 0);
      this.canvas = next;
      this.ctx = nctx;
    }

    snapshot() {
      return {
        id: this.id,
        name: this.name,
        visible: this.visible,
        opacity: this.opacity,
        blend: this.blend,
        adjustments: { ...this.adjustments },
        dataURL: this.canvas.toDataURL("image/png"),
      };
    }

    filterString() {
      const a = this.adjustments;
      const parts = [];
      const brightness = clamp(100 + a.brightness + a.exposure * 0.85, 0, 400);
      const contrast = clamp(100 + a.contrast, 0, 400);
      const saturation = clamp(100 + a.saturation, 0, 400);

      parts.push(`brightness(${brightness / 100})`);
      parts.push(`contrast(${contrast / 100})`);
      parts.push(`saturate(${saturation / 100})`);
      if (a.hue) parts.push(`hue-rotate(${a.hue}deg)`);
      if (a.blur) parts.push(`blur(${a.blur}px)`);
      return parts.join(" ");
    }
  }

  function showToast(message, level = "ok") {
    const stack = $("#toastStack");
    const el = document.createElement("div");
    el.className = "toast" + (level === "error" ? " error" : level === "warn" ? " warn" : "");
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(6px)";
      setTimeout(() => el.remove(), 180);
    }, 3200);
  }

  function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c])
    );
  }

  function inferMime(name) {
    const n = String(name || "").toLowerCase();
    if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
    if (n.endsWith(".webp")) return "image/webp";
    return "image/png";
  }

  function extFromMime(mime) {
    if (mime === "image/jpeg") return "jpg";
    if (mime === "image/webp") return "webp";
    return "png";
  }

  function makeEditedName(name, mime = "image/png") {
    const ext = extFromMime(mime);
    const clean = String(name || "untitled").replace(/\.[^.]+$/, "");
    return `${clean}-edited.${ext}`;
  }

  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlob(c, type = "image/png", quality = 0.92) {
    return new Promise((resolve, reject) => {
      c.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Canvas export failed"))), type, quality);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (!String(src).startsWith("data:") && !String(src).startsWith("blob:")) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image failed to load"));
      img.src = src;
    });
  }

  function copyCanvas(source) {
    const c = document.createElement("canvas");
    c.width = source.width;
    c.height = source.height;
    c.getContext("2d").drawImage(source, 0, 0);
    return c;
  }

  async function layerFromDataURL(snapshot) {
    const img = await loadImage(snapshot.dataURL);
    const l = new Layer(snapshot.name, img.naturalWidth || img.width, img.naturalHeight || img.height);
    l.id = snapshot.id;
    l.visible = snapshot.visible;
    l.opacity = snapshot.opacity;
    l.blend = snapshot.blend;
    l.adjustments = { ...Object.fromEntries(ADJUSTMENTS.map((a) => [a.key, a.def])), ...snapshot.adjustments };
    l.ctx.drawImage(img, 0, 0);
    return l;
  }

  function activeLayer() {
    return state.layers.find((l) => l.id === state.activeId) || null;
  }

  function setCanvasSize(w, h) {
    state.w = Math.max(1, Math.floor(w));
    state.h = Math.max(1, Math.floor(h));

    canvas.width = state.w;
    canvas.height = state.h;
    overlay.width = state.w;
    overlay.height = state.h;
    gridOverlay.width = state.w;
    gridOverlay.height = state.h;

    canvas.style.width = state.w + "px";
    canvas.style.height = state.h + "px";
    overlay.style.width = state.w + "px";
    overlay.style.height = state.h + "px";
    gridOverlay.style.width = state.w + "px";
    gridOverlay.style.height = state.h + "px";

    if (state.showGrid) drawGrid();
    if (state.showRulers) drawRulers();
  }

  function resizeDocument(w, h, scaleLayers = true) {
    for (const l of state.layers) l.resize(w, h, scaleLayers);
    if (state.maskLayer) state.maskLayer.resize(w, h, scaleLayers);
    setCanvasSize(w, h);
    updateImageInfo();
  }

  function drawVignette(t, w, h, amount) {
    const max = Math.max(w, h);
    const g = t.createRadialGradient(w / 2, h / 2, max * 0.25, w / 2, h / 2, max * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${clamp(amount / 100, 0, 0.86)})`);
    t.save();
    t.globalCompositeOperation = "source-over";
    t.fillStyle = g;
    t.fillRect(0, 0, w, h);
    t.restore();
  }

  function drawGrain(t, w, h, amount) {
    const intensity = clamp(amount / 100, 0, 1);
    if (!intensity) return;
    const img = t.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 55 * intensity;
      d[i] = clamp(d[i] + n, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n, 0, 255);
    }
    t.putImageData(img, 0, 0);
  }

  function composite(target = ctx, w = state.w, h = state.h, opts = {}) {
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.clearRect(0, 0, w, h);

    if (opts.white) {
      target.fillStyle = "#ffffff";
      target.fillRect(0, 0, w, h);
    }

    for (const layer of state.layers) {
      if (!layer.visible) continue;
      target.save();
      target.globalAlpha = layer.opacity;
      target.globalCompositeOperation = layer.blend;
      target.filter = layer.filterString() || "none";
      target.drawImage(layer.canvas, 0, 0, w, h);
      target.restore();

      if (opts.bake) {
        if (layer.adjustments.vignette > 0) drawVignette(target, w, h, layer.adjustments.vignette);
        if (layer.adjustments.grain > 0) drawGrain(target, w, h, layer.adjustments.grain);
      }
    }

    target.restore();
  }

  function renderDocument() {
    composite(ctx, state.w, state.h);
    renderPreview();
  }

  function renderPreview() {
    if (!state.w || !state.h) return;
    const maxW = 260;
    const maxH = 190;
    const ar = state.w / state.h;
    let w = maxW;
    let h = Math.round(maxW / ar);
    if (h > maxH) {
      h = maxH;
      w = Math.round(maxH * ar);
    }
    previewCanvas.width = Math.max(1, w);
    previewCanvas.height = Math.max(1, h);
    composite(pctx, previewCanvas.width, previewCanvas.height);
  }

  function applyTransform() {
    stage.style.transform = `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom})`;
    const pct = Math.round(state.zoom * 100) + "%";
    $("#zoomReadout").textContent = pct;
    $("#zoomInfo").textContent = pct;
    if (state.showRulers) drawRulers();
  }

  function fitCanvasToView() {
    const r = viewport.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const pad = 44;
    const z = Math.min((r.width - pad) / state.w, (r.height - pad) / state.h, 1);
    state.zoom = clamp(z, 0.05, 32);
    state.pan.x = (r.width - state.w * state.zoom) / 2;
    state.pan.y = (r.height - state.h * state.zoom) / 2;
    applyTransform();
  }

  function zoom100() {
    const r = viewport.getBoundingClientRect();
    state.zoom = 1;
    state.pan.x = (r.width - state.w) / 2;
    state.pan.y = (r.height - state.h) / 2;
    applyTransform();
  }

  function zoomTo(nextZoom, cx = null, cy = null) {
    const r = viewport.getBoundingClientRect();
    if (cx === null || cy === null) {
      cx = r.width / 2;
      cy = r.height / 2;
    }
    const old = state.zoom;
    state.zoom = clamp(nextZoom, 0.05, 32);
    state.pan.x = cx - (cx - state.pan.x) * (state.zoom / old);
    state.pan.y = cy - (cy - state.pan.y) * (state.zoom / old);
    applyTransform();
  }

  function screenToImage(e) {
    const r = viewport.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    return {
      x: (sx - state.pan.x) / state.zoom,
      y: (sy - state.pan.y) / state.zoom,
      sx,
      sy,
    };
  }

  function insideCanvas(p) {
    return p.x >= 0 && p.y >= 0 && p.x <= state.w && p.y <= state.h;
  }

  function drawGrid() {
    gridCtx.clearRect(0, 0, state.w, state.h);
    const step = 50;
    gridCtx.save();
    gridCtx.strokeStyle = "rgba(255,255,255,.18)";
    gridCtx.lineWidth = 1;
    for (let x = 0; x <= state.w; x += step) {
      gridCtx.beginPath();
      gridCtx.moveTo(x + 0.5, 0);
      gridCtx.lineTo(x + 0.5, state.h);
      gridCtx.stroke();
    }
    for (let y = 0; y <= state.h; y += step) {
      gridCtx.beginPath();
      gridCtx.moveTo(0, y + 0.5);
      gridCtx.lineTo(state.w, y + 0.5);
      gridCtx.stroke();
    }
    gridCtx.restore();
  }

  function drawRulers() {
    const top = $("#rulerTop");
    const left = $("#rulerLeft");
    const vr = viewport.getBoundingClientRect();

    top.width = Math.max(1, Math.floor(vr.width));
    top.height = 16;
    left.width = 16;
    left.height = Math.max(1, Math.floor(vr.height));

    top.style.width = top.width + "px";
    top.style.left = "0";
    top.style.top = "0";
    left.style.height = left.height + "px";
    left.style.left = "0";
    left.style.top = "0";

    const tt = top.getContext("2d");
    const lt = left.getContext("2d");
    tt.clearRect(0, 0, top.width, top.height);
    lt.clearRect(0, 0, left.width, left.height);

    tt.fillStyle = "#8aa0c5";
    tt.font = "10px ui-monospace, monospace";
    lt.fillStyle = "#8aa0c5";
    lt.font = "10px ui-monospace, monospace";

    const step = 100;
    for (let x = 0; x <= state.w; x += step) {
      const sx = state.pan.x + x * state.zoom;
      if (sx < -50 || sx > top.width + 50) continue;
      tt.fillRect(sx, 10, 1, 6);
      tt.fillText(String(x), sx + 3, 9);
    }

    for (let y = 0; y <= state.h; y += step) {
      const sy = state.pan.y + y * state.zoom;
      if (sy < -50 || sy > left.height + 50) continue;
      lt.fillRect(10, sy, 6, 1);
      lt.save();
      lt.translate(9, sy + 2);
      lt.rotate(-Math.PI / 2);
      lt.fillText(String(y), 0, 0);
      lt.restore();
    }
  }

  function renderLayerList() {
    const list = $("#layerList");
    list.innerHTML = "";

    for (let i = state.layers.length - 1; i >= 0; i--) {
      const layer = state.layers[i];
      const row = document.createElement("div");
      row.className = "layer" + (layer.id === state.activeId ? " active" : "");
      row.dataset.id = layer.id;

      const vis = document.createElement("button");
      vis.className = "icon-btn" + (layer.visible ? "" : " off");
      vis.textContent = layer.visible ? "👁" : "◌";
      vis.title = "Toggle visibility";
      vis.onclick = (e) => {
        e.stopPropagation();
        layer.visible = !layer.visible;
        renderDocument();
        renderLayerList();
        pushHistory(layer.visible ? "Show layer" : "Hide layer");
      };

      const thumbWrap = document.createElement("div");
      thumbWrap.className = "thumb";
      const thumb = document.createElement("canvas");
      thumb.width = 42;
      thumb.height = 30;
      const tctx = thumb.getContext("2d");
      tctx.clearRect(0, 0, thumb.width, thumb.height);
      tctx.drawImage(layer.canvas, 0, 0, thumb.width, thumb.height);
      thumbWrap.appendChild(thumb);

      const name = document.createElement("div");
      name.className = "name";
      name.textContent = layer.name;

      const op = document.createElement("div");
      op.className = "muted";
      op.style.fontSize = "10px";
      op.textContent = Math.round(layer.opacity * 100) + "%";

      row.appendChild(vis);
      row.appendChild(thumbWrap);
      row.appendChild(name);
      row.appendChild(op);

      row.onclick = () => {
        state.activeId = layer.id;
        renderLayerList();
        syncLayerControls();
      };

      row.ondblclick = () => {
        const next = prompt("Layer name", layer.name);
        if (next !== null) {
          layer.name = next.trim() || layer.name;
          renderLayerList();
          syncLayerControls();
          pushHistory("Rename layer");
        }
      };

      list.appendChild(row);
    }

    $("#layerCount").textContent = String(state.layers.length);
    syncLayerControls();
  }

  function syncLayerControls() {
    const l = activeLayer();
    if (!l) {
      $("#layerInfo").textContent = "No layer";
      return;
    }
    $("#layerName").value = l.name;
    $("#layerOpacity").value = Math.round(l.opacity * 100);
    $("#layerOpacityRange").value = Math.round(l.opacity * 100);
    $("#layerBlend").value = l.blend;
    $("#layerInfo").textContent = `Layer: "${l.name}"`;
    syncAdjustPanel();
  }

  function addLayer(name = "New layer", makeActive = true) {
    const l = new Layer(name, state.w, state.h);
    state.layers.push(l);
    if (makeActive) state.activeId = l.id;
    renderLayerList();
    renderDocument();
    return l;
  }

  function duplicateLayer() {
    const l = activeLayer();
    if (!l) return;
    const d = new Layer(l.name + " copy", state.w, state.h);
    d.visible = l.visible;
    d.opacity = l.opacity;
    d.blend = l.blend;
    d.adjustments = { ...l.adjustments };
    d.ctx.drawImage(l.canvas, 0, 0);
    const idx = state.layers.indexOf(l);
    state.layers.splice(idx + 1, 0, d);
    state.activeId = d.id;
    renderLayerList();
    renderDocument();
    pushHistory("Duplicate layer");
  }

  function deleteLayer() {
    if (state.layers.length <= 1) {
      showToast("Cannot delete the only layer", "warn");
      return;
    }
    const idx = state.layers.findIndex((l) => l.id === state.activeId);
    if (idx < 0) return;
    state.layers.splice(idx, 1);
    state.activeId = state.layers[Math.max(0, idx - 1)].id;
    renderLayerList();
    renderDocument();
    pushHistory("Delete layer");
  }

  function moveLayer(dir) {
    const idx = state.layers.findIndex((l) => l.id === state.activeId);
    const ni = idx + dir;
    if (idx < 0 || ni < 0 || ni >= state.layers.length) return;
    [state.layers[idx], state.layers[ni]] = [state.layers[ni], state.layers[idx]];
    renderLayerList();
    renderDocument();
    pushHistory("Reorder layer");
  }

  function mergeDown() {
    const idx = state.layers.findIndex((l) => l.id === state.activeId);
    if (idx <= 0) {
      showToast("No layer below to merge into", "warn");
      return;
    }

    const upper = state.layers[idx];
    const lower = state.layers[idx - 1];

    lower.ctx.save();
    lower.ctx.globalAlpha = upper.opacity;
    lower.ctx.globalCompositeOperation = upper.blend;
    lower.ctx.filter = upper.filterString() || "none";
    lower.ctx.drawImage(upper.canvas, 0, 0);
    lower.ctx.restore();

    state.layers.splice(idx, 1);
    state.activeId = lower.id;
    renderLayerList();
    renderDocument();
    pushHistory("Merge down");
  }

  function flattenAll() {
    if (!state.layers.length) return;
    const merged = new Layer("Flattened", state.w, state.h);
    composite(merged.ctx, state.w, state.h, { white: false, bake: true });
    state.layers = [merged];
    state.activeId = merged.id;
    renderLayerList();
    renderDocument();
    pushHistory("Flatten");
  }

  function buildAdjustSliders() {
    const wrap = $("#adjustSliders");
    wrap.innerHTML = "";

    for (const a of ADJUSTMENTS) {
      const row = document.createElement("div");
      row.className = "range-row";
      row.innerHTML = `
        <span class="label">${escapeHTML(a.label)}</span>
        <input type="number" class="adj-num" data-key="${a.key}" min="${a.min}" max="${a.max}" value="${a.def}" />
        <input type="range" class="adj-range" data-key="${a.key}" min="${a.min}" max="${a.max}" value="${a.def}" />
      `;
      wrap.appendChild(row);
    }

    $$(".adj-range").forEach((r) => {
      r.addEventListener("input", () => {
        const n = $(`.adj-num[data-key="${r.dataset.key}"]`);
        n.value = r.value;
        setAdjustment(r.dataset.key, Number(r.value), false);
      });
      r.addEventListener("change", () => pushHistory("Adjust layer"));
    });

    $$(".adj-num").forEach((n) => {
      n.addEventListener("input", () => {
        const r = $(`.adj-range[data-key="${n.dataset.key}"]`);
        r.value = n.value;
        setAdjustment(n.dataset.key, Number(n.value), false);
      });
      n.addEventListener("change", () => pushHistory("Adjust layer"));
    });
  }

  function setAdjustment(key, value) {
    const l = activeLayer();
    if (!l) return;
    l.adjustments[key] = value;
    renderDocument();
  }

  function syncAdjustPanel() {
    const l = activeLayer();
    for (const a of ADJUSTMENTS) {
      const v = l ? l.adjustments[a.key] : a.def;
      const n = $(`.adj-num[data-key="${a.key}"]`);
      const r = $(`.adj-range[data-key="${a.key}"]`);
      if (n) n.value = v;
      if (r) r.value = v;
    }
  }

  function resetAdjustments() {
    const l = activeLayer();
    if (!l) return;
    for (const a of ADJUSTMENTS) l.adjustments[a.key] = a.def;
    syncAdjustPanel();
    renderDocument();
    pushHistory("Reset adjustments");
  }

  function bakeAdjustments() {
    const l = activeLayer();
    if (!l) return;

    const tmp = document.createElement("canvas");
    tmp.width = state.w;
    tmp.height = state.h;
    const t = tmp.getContext("2d", { willReadFrequently: true });
    t.filter = l.filterString() || "none";
    t.drawImage(l.canvas, 0, 0);

    if (l.adjustments.vignette > 0) drawVignette(t, state.w, state.h, l.adjustments.vignette);
    if (l.adjustments.grain > 0) drawGrain(t, state.w, state.h, l.adjustments.grain);

    l.clear();
    l.ctx.drawImage(tmp, 0, 0);

    for (const a of ADJUSTMENTS) l.adjustments[a.key] = a.def;

    syncAdjustPanel();
    renderLayerList();
    renderDocument();
    pushHistory("Bake adjustments");
  }

  function buildPresetChips() {
    const wrap = $("#presetChips");
    wrap.innerHTML = "";
    for (const name of Object.keys(PRESETS)) {
      const chip = document.createElement("div");
      chip.className = "chip";
      chip.textContent = name;
      chip.onclick = () => applyPreset(name);
      wrap.appendChild(chip);
    }
  }

  function applyPreset(name) {
    const l = activeLayer();
    if (!l) return;
    for (const a of ADJUSTMENTS) l.adjustments[a.key] = a.def;
    for (const [k, v] of Object.entries(PRESETS[name] || {})) l.adjustments[k] = v;
    syncAdjustPanel();
    renderDocument();
    pushHistory(`Preset: ${name}`);
  }

  function snapshotDocument() {
    return {
      w: state.w,
      h: state.h,
      fileName: state.fileName,
      mimeType: state.mimeType,
      activeId: state.activeId,
      layers: state.layers.map((l) => l.snapshot()),
    };
  }

  function pushHistory(name) {
    if (state.history.restoring) return;
    const h = state.history;
    h.entries = h.entries.slice(0, h.pointer + 1);
    h.entries.push({ name, snap: snapshotDocument() });
    if (h.entries.length > h.max) h.entries.shift();
    h.pointer = h.entries.length - 1;
    renderHistory();
  }

  async function restoreSnapshot(snap) {
    state.history.restoring = true;
    try {
      setCanvasSize(snap.w, snap.h);
      state.fileName = snap.fileName || state.fileName;
      state.mimeType = snap.mimeType || state.mimeType;
      state.layers = [];
      for (const ls of snap.layers) state.layers.push(await layerFromDataURL(ls));
      state.activeId = snap.activeId;
      if (!activeLayer() && state.layers.length) state.activeId = state.layers[state.layers.length - 1].id;
      renderLayerList();
      renderDocument();
      updateImageInfo();
      clearOverlay();
    } finally {
      state.history.restoring = false;
    }
  }

  async function undo() {
    const h = state.history;
    if (h.pointer <= 0) {
      showToast("Nothing to undo", "warn");
      return;
    }
    h.pointer--;
    await restoreSnapshot(h.entries[h.pointer].snap);
    renderHistory();
  }

  async function redo() {
    const h = state.history;
    if (h.pointer >= h.entries.length - 1) {
      showToast("Nothing to redo", "warn");
      return;
    }
    h.pointer++;
    await restoreSnapshot(h.entries[h.pointer].snap);
    renderHistory();
  }

  async function jumpHistory(index) {
    if (index < 0 || index >= state.history.entries.length) return;
    state.history.pointer = index;
    await restoreSnapshot(state.history.entries[index].snap);
    renderHistory();
  }

  function renderHistory() {
    const h = state.history;
    const list = $("#historyList");
    list.innerHTML = "";

    for (let i = h.entries.length - 1; i >= 0; i--) {
      const item = h.entries[i];
      const row = document.createElement("div");
      row.className =
        "history-item" + (i === h.pointer ? " current" : "") + (i > h.pointer ? " future" : "");
      row.innerHTML = `
        <div class="muted">${i}</div>
        <div class="name">${escapeHTML(item.name)}</div>
        <div class="muted">${i === h.pointer ? "●" : ""}</div>
      `;
      row.onclick = () => jumpHistory(i);
      list.appendChild(row);
    }

    $("#histCount").textContent = `${h.pointer + 1} / ${h.entries.length}`;
  }

  function setTool(tool) {
    state.tool = tool;
    $$(".tool-btn").forEach((b) => b.classList.toggle("active", b.dataset.tool === tool));

    const names = {
      move: "Move",
      draw: "Draw",
      erase: "Erase",
      rect: "Rectangle",
      ellipse: "Ellipse",
      arrow: "Arrow",
      text: "Text",
      crop: "Crop",
      redact: "Redact",
      mask: "Mask",
      eyedrop: "Eyedropper",
      pan: "Pan",
    };

    $("#toolInfo").textContent = "Tool: " + (names[tool] || tool);

    viewport.style.cursor =
      {
        move: "move",
        draw: "crosshair",
        erase: "crosshair",
        rect: "crosshair",
        ellipse: "crosshair",
        arrow: "crosshair",
        text: "text",
        crop: "crosshair",
        redact: "crosshair",
        mask: "crosshair",
        eyedrop: "crosshair",
        pan: "grab",
      }[tool] || "default";

    const cropBar = $("#cropApplyBar");
    if (cropBar) cropBar.style.display = tool === "crop" ? "" : "none";

    if (tool === "mask") renderMaskOverlay();
    else if (tool === "crop" && state.cropRect) drawCropOverlay();
    else clearOverlay();
  }

  function clearOverlay() {
    octx.clearRect(0, 0, overlay.width, overlay.height);
  }

  function ensureMask() {
    if (!state.maskLayer || state.maskLayer.canvas.width !== state.w || state.maskLayer.canvas.height !== state.h) {
      const old = state.maskLayer ? state.maskLayer.canvas : null;
      state.maskLayer = new Layer("AI Mask", state.w, state.h);
      if (old) state.maskLayer.ctx.drawImage(old, 0, 0, state.w, state.h);
    }
    return state.maskLayer;
  }

  function clearMask() {
    if (state.maskLayer) state.maskLayer.clear();
    if (state.tool === "mask") renderMaskOverlay();
    else clearOverlay();
    showToast("Mask cleared");
  }

  function maskHasPaint() {
    if (!state.maskLayer) return false;
    const data = state.maskLayer.ctx.getImageData(0, 0, state.w, state.h).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) return true;
    }
    return false;
  }

  function renderMaskOverlay() {
    clearOverlay();
    if (!state.maskLayer) return;

    const tmp = document.createElement("canvas");
    tmp.width = state.w;
    tmp.height = state.h;
    const t = tmp.getContext("2d", { willReadFrequently: true });
    t.drawImage(state.maskLayer.canvas, 0, 0);
    const img = t.getImageData(0, 0, state.w, state.h);
    const d = img.data;

    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      d[i] = 239;
      d[i + 1] = 68;
      d[i + 2] = 68;
      d[i + 3] = Math.round(a * 0.48);
    }

    t.putImageData(img, 0, 0);
    octx.drawImage(tmp, 0, 0);
  }

  function setupBrush(target, erase = false) {
    target.save();
    target.lineCap = "round";
    target.lineJoin = "round";
    target.lineWidth = state.brush.size;

    if (erase) {
      target.globalCompositeOperation = "destination-out";
      target.globalAlpha = 1;
      target.strokeStyle = "rgba(0,0,0,1)";
    } else {
      target.globalCompositeOperation = "source-over";
      target.globalAlpha = state.brush.opacity / 100;
      target.strokeStyle = state.brush.color;
    }

    const soft = (100 - state.brush.hardness) / 100;
    target.filter = soft > 0 ? `blur(${Math.max(0.35, state.brush.size * soft * 0.22)}px)` : "none";
  }

  function setupMaskBrush(target) {
    target.save();
    target.lineCap = "round";
    target.lineJoin = "round";
    target.lineWidth = state.brush.size;
    target.globalCompositeOperation = "source-over";
    target.globalAlpha = state.brush.opacity / 100;
    target.strokeStyle = "#ffffff";
    const soft = (100 - state.brush.hardness) / 100;
    target.filter = soft > 0 ? `blur(${Math.max(0.35, state.brush.size * soft * 0.22)}px)` : "none";
  }

  function normalizeRect(x1, y1, x2, y2) {
    let w = x2 - x1;
    let h = y2 - y1;

    if (state.shape.aspectLock && w && h) {
      const ratio = state.w / state.h;
      if (Math.abs(w) / Math.abs(h) > ratio) {
        w = Math.sign(w) * Math.abs(h) * ratio;
      } else {
        h = (Math.sign(h) * Math.abs(w)) / ratio;
      }
      x2 = x1 + w;
      y2 = y1 + h;
    }

    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      w: Math.abs(w),
      h: Math.abs(h),
      x2,
      y2,
    };
  }

  function drawArrow(t, x1, y1, x2, y2) {
    const head = Math.max(10, state.brush.size * 2.6);
    const angle = Math.atan2(y2 - y1, x2 - x1);

    t.beginPath();
    t.moveTo(x1, y1);
    t.lineTo(x2, y2);
    t.stroke();

    t.beginPath();
    t.moveTo(x2, y2);
    t.lineTo(x2 - head * Math.cos(angle - Math.PI / 7), y2 - head * Math.sin(angle - Math.PI / 7));
    t.lineTo(x2 - head * Math.cos(angle + Math.PI / 7), y2 - head * Math.sin(angle + Math.PI / 7));
    t.closePath();
    t.fill();
  }

  function drawShape(t, type, x1, y1, x2, y2, preview = false) {
    const r = normalizeRect(x1, y1, x2, y2);

    t.save();
    t.strokeStyle = state.brush.color;
    t.fillStyle = type === "redact" ? "#000000" : state.brush.color;
    t.globalAlpha = preview ? 0.82 : state.brush.opacity / 100;
    t.lineWidth = state.brush.size;
    t.lineCap = "round";
    t.lineJoin = "round";
    if (preview && type !== "arrow" && type !== "redact") t.setLineDash([8, 5]);

    if (type === "rect") {
      if (state.shape.fill) t.fillRect(r.x, r.y, r.w, r.h);
      else t.strokeRect(r.x, r.y, r.w, r.h);
    } else if (type === "ellipse") {
      t.beginPath();
      t.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
      if (state.shape.fill) t.fill();
      else t.stroke();
    } else if (type === "arrow") {
      drawArrow(t, x1, y1, x2, y2);
    } else if (type === "redact") {
      t.globalAlpha = preview ? 0.65 : 1;
      t.fillRect(r.x, r.y, r.w, r.h);
    }

    t.restore();
  }

  function drawPreviewShape(type, x1, y1, x2, y2) {
    clearOverlay();
    drawShape(octx, type, x1, y1, x2, y2, true);
  }

  function drawCropOverlay() {
    clearOverlay();
    if (!state.cropRect) return;

    const r = state.cropRect;
    if (r.w < 4 || r.h < 4) return;

    octx.save();
    octx.fillStyle = "rgba(0,0,0,.56)";
    octx.fillRect(0, 0, state.w, state.h);
    octx.clearRect(r.x, r.y, r.w, r.h);

    octx.strokeStyle = "#22d3ee";
    octx.lineWidth = Math.max(2, state.w / 700);
    octx.setLineDash([10, 6]);
    octx.strokeRect(r.x, r.y, r.w, r.h);

    octx.setLineDash([]);
    octx.strokeStyle = "rgba(255,255,255,.32)";
    octx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      octx.beginPath();
      octx.moveTo(r.x + (r.w * i) / 3, r.y);
      octx.lineTo(r.x + (r.w * i) / 3, r.y + r.h);
      octx.stroke();
      octx.beginPath();
      octx.moveTo(r.x, r.y + (r.h * i) / 3);
      octx.lineTo(r.x + r.w, r.y + (r.h * i) / 3);
      octx.stroke();
    }

    const label = `${Math.round(r.w)} × ${Math.round(r.h)}`;
    octx.font = "12px ui-monospace, monospace";
    const tw = Math.ceil(octx.measureText(label).width + 18);
    octx.fillStyle = "rgba(0,0,0,.72)";
    octx.fillRect(r.x, Math.max(0, r.y - 24), tw, 20);
    octx.fillStyle = "#fff";
    octx.fillText(label, r.x + 8, Math.max(14, r.y - 9));
    octx.restore();
  }

  function commitText(x, y) {
    const l = activeLayer();
    const content = state.text.content.trim();
    if (!l || !content) {
      showToast("Text is empty", "warn");
      return;
    }

    l.ctx.save();
    l.ctx.fillStyle = state.brush.color;
    l.ctx.globalAlpha = state.brush.opacity / 100;
    l.ctx.font = `${state.text.weight} ${state.text.size}px Inter, system-ui, sans-serif`;
    l.ctx.textBaseline = "top";
    l.ctx.fillText(content, x, y);
    l.ctx.restore();

    renderDocument();
    renderLayerList();
    pushHistory("Add text");
  }

  function pickColor(x, y) {
    const tmp = document.createElement("canvas");
    tmp.width = state.w;
    tmp.height = state.h;
    composite(tmp.getContext("2d", { willReadFrequently: true }), state.w, state.h);
    const data = tmp
      .getContext("2d")
      .getImageData(clamp(Math.floor(x), 0, state.w - 1), clamp(Math.floor(y), 0, state.h - 1), 1, 1).data;
    const hex = "#" + [data[0], data[1], data[2]].map((v) => v.toString(16).padStart(2, "0")).join("");
    state.brush.color = hex;
    $("#colorInput").value = hex;
    showToast(`Picked ${hex}`);
  }

  function applyCrop() {
    if (!state.cropRect) {
      showToast("Drag a crop area first", "warn");
      return;
    }

    const r = state.cropRect;
    const x = clamp(Math.floor(r.x), 0, state.w - 1);
    const y = clamp(Math.floor(r.y), 0, state.h - 1);
    const w = clamp(Math.floor(r.w), 1, state.w - x);
    const h = clamp(Math.floor(r.h), 1, state.h - y);

    if (w < 2 || h < 2) {
      showToast("Crop area too small", "warn");
      return;
    }

    for (const l of state.layers) {
      const next = document.createElement("canvas");
      next.width = w;
      next.height = h;
      const nctx = next.getContext("2d", { willReadFrequently: true });
      nctx.drawImage(l.canvas, x, y, w, h, 0, 0, w, h);
      l.canvas = next;
      l.ctx = nctx;
    }

    if (state.maskLayer) {
      const next = document.createElement("canvas");
      next.width = w;
      next.height = h;
      const nctx = next.getContext("2d", { willReadFrequently: true });
      nctx.drawImage(state.maskLayer.canvas, x, y, w, h, 0, 0, w, h);
      state.maskLayer.canvas = next;
      state.maskLayer.ctx = nctx;
    }

    setCanvasSize(w, h);
    state.cropRect = null;
    clearOverlay();
    renderDocument();
    renderLayerList();
    fitCanvasToView();
    updateImageInfo();
    pushHistory(`Crop ${w}×${h}`);
  }

  function rotateCanvas(source, dir) {
    // dir: 1 = clockwise 90°, -1 = counter-clockwise 90°
    const next = document.createElement("canvas");
    next.width = source.height;
    next.height = source.width;
    const nctx = next.getContext("2d", { willReadFrequently: true });
    nctx.save();
    if (dir > 0) {
      nctx.translate(next.width, 0);
      nctx.rotate(Math.PI / 2);
    } else {
      nctx.translate(0, next.height);
      nctx.rotate(-Math.PI / 2);
    }
    nctx.drawImage(source, 0, 0);
    nctx.restore();
    return next;
  }

  function rotateDocument(dir) {
    for (const l of state.layers) {
      l.canvas = rotateCanvas(l.canvas, dir);
      l.ctx = l.canvas.getContext("2d", { willReadFrequently: true });
    }
    if (state.maskLayer) {
      state.maskLayer.canvas = rotateCanvas(state.maskLayer.canvas, dir);
      state.maskLayer.ctx = state.maskLayer.canvas.getContext("2d", { willReadFrequently: true });
    }
    state.cropRect = null;
    setCanvasSize(state.h, state.w);
    clearOverlay();
    renderDocument();
    renderLayerList();
    fitCanvasToView();
    updateImageInfo();
    pushHistory(dir > 0 ? "Rotate 90° CW" : "Rotate 90° CCW");
  }

  function beginPan(e) {
    state.panning = true;
    state.panStart = { x: e.clientX, y: e.clientY, px: state.pan.x, py: state.pan.y };
    viewport.style.cursor = "grabbing";
    try {
      viewport.setPointerCapture(e.pointerId);
    } catch {}
  }

  function updatePan(e) {
    if (!state.panning) return;
    state.pan.x = state.panStart.px + e.clientX - state.panStart.x;
    state.pan.y = state.panStart.py + e.clientY - state.panStart.y;
    applyTransform();
  }

  function endPan(e) {
    state.panning = false;
    try {
      viewport.releasePointerCapture(e.pointerId);
    } catch {}
    setTool(state.tool);
  }

  function onPointerDown(e) {
    if (e.button === 1 || state.spaceHeld || state.tool === "pan") {
      e.preventDefault();
      beginPan(e);
      return;
    }

    const p = screenToImage(e);
    $("#cursorInfo").textContent = `(${Math.round(p.x)}, ${Math.round(p.y)})`;

    if (!insideCanvas(p)) {
      beginPan(e);
      return;
    }

    if (state.tool === "text") {
      commitText(p.x, p.y);
      return;
    }

    if (state.tool === "eyedrop") {
      pickColor(p.x, p.y);
      return;
    }

    const l = activeLayer();
    if (!l && state.tool !== "mask") return;

    state.dragging = true;
    state.moved = false;
    state.start = { x: p.x, y: p.y };
    state.last = { x: p.x, y: p.y };
    try {
      viewport.setPointerCapture(e.pointerId);
    } catch {}

    if (state.tool === "draw" || state.tool === "erase") {
      setupBrush(l.ctx, state.tool === "erase");
      state.brushCtx = l.ctx;
      l.ctx.beginPath();
      l.ctx.moveTo(p.x, p.y);
      l.ctx.lineTo(p.x + 0.01, p.y + 0.01);
      l.ctx.stroke();
      renderDocument();
    } else if (state.tool === "mask") {
      const m = ensureMask();
      setupMaskBrush(m.ctx);
      state.brushCtx = m.ctx;
      m.ctx.beginPath();
      m.ctx.moveTo(p.x, p.y);
      m.ctx.lineTo(p.x + 0.01, p.y + 0.01);
      m.ctx.stroke();
      renderMaskOverlay();
    } else if (state.tool === "move") {
      state.moveSnapshot = copyCanvas(l.canvas);
    }
  }

  function onPointerMove(e) {
    const p = screenToImage(e);
    $("#cursorInfo").textContent = `(${Math.round(p.x)}, ${Math.round(p.y)})`;

    if (state.panning) {
      updatePan(e);
      return;
    }

    if (!state.dragging) return;

    const l = activeLayer();

    if (state.tool === "draw" || state.tool === "erase") {
      if (!l) return;
      l.ctx.lineTo(p.x, p.y);
      l.ctx.stroke();
      state.moved = true;
      renderDocument();
    } else if (state.tool === "mask") {
      const m = ensureMask();
      m.ctx.lineTo(p.x, p.y);
      m.ctx.stroke();
      state.moved = true;
      renderMaskOverlay();
    } else if (["rect", "ellipse", "arrow", "redact"].includes(state.tool)) {
      drawPreviewShape(state.tool, state.start.x, state.start.y, p.x, p.y);
      state.moved = true;
    } else if (state.tool === "crop") {
      state.cropRect = normalizeRect(state.start.x, state.start.y, p.x, p.y);
      drawCropOverlay();
      state.moved = true;
    } else if (state.tool === "move") {
      if (!l || !state.moveSnapshot) return;
      l.clear();
      l.ctx.drawImage(state.moveSnapshot, p.x - state.start.x, p.y - state.start.y);
      state.moved = true;
      renderDocument();
    }
  }

  function onPointerUp(e) {
    if (state.panning) {
      endPan(e);
      return;
    }

    if (!state.dragging) return;

    const p = screenToImage(e);
    const l = activeLayer();
    state.dragging = false;
    try {
      viewport.releasePointerCapture(e.pointerId);
    } catch {}

    if (state.tool === "draw" || state.tool === "erase") {
      if (state.brushCtx) state.brushCtx.restore();
      state.brushCtx = null;
      renderDocument();
      renderLayerList();
      pushHistory(state.tool === "draw" ? "Draw" : "Erase");
    } else if (state.tool === "mask") {
      if (state.brushCtx) state.brushCtx.restore();
      state.brushCtx = null;
      renderMaskOverlay();
      showToast("Mask updated");
    } else if (["rect", "ellipse", "arrow", "redact"].includes(state.tool)) {
      clearOverlay();
      if (l && state.moved) {
        drawShape(l.ctx, state.tool, state.start.x, state.start.y, p.x, p.y, false);
        renderDocument();
        renderLayerList();
        pushHistory(state.tool === "redact" ? "Redact" : "Draw shape");
      }
    } else if (state.tool === "crop") {
      if (state.cropRect) {
        drawCropOverlay();
        showToast("Press Enter or click Apply crop");
      }
    } else if (state.tool === "move") {
      state.moveSnapshot = null;
      if (state.moved) {
        renderLayerList();
        pushHistory("Move layer");
      }
    }
  }

  async function openImage() {
    if ("showOpenFilePicker" in window) {
      try {
        const [handle] = await window.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: "Images",
              accept: { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"] },
            },
          ],
        });
        state.fileHandle = handle;
        const file = await handle.getFile();
        await loadBlob(file, file.name);
        return;
      } catch (e) {
        if (e.name !== "AbortError") showToast("Open failed: " + e.message, "error");
        return;
      }
    }

    fileInput.click();
  }

  async function loadBlob(blob, name = "image.png") {
    try {
      const dataURL = await blobToDataURL(blob);
      const img = await loadImage(dataURL);

      setCanvasSize(img.naturalWidth || img.width, img.naturalHeight || img.height);
      state.fileName = name;
      state.mimeType = blob.type || inferMime(name);
      state.originalDataURL = dataURL;
      state.maskLayer = null;

      const bg = new Layer("Background", state.w, state.h);
      bg.ctx.drawImage(img, 0, 0, state.w, state.h);
      state.layers = [bg];
      state.activeId = bg.id;

      state.history = { entries: [], pointer: -1, max: 30, restoring: false };

      $("#exportFmt").value = ["image/png", "image/jpeg", "image/webp"].includes(state.mimeType)
        ? state.mimeType
        : "image/png";
      $("#fileStatus").textContent = `Loaded: ${name}`;

      renderLayerList();
      renderDocument();
      updateImageInfo();
      fitCanvasToView();
      pushHistory("Open image");
      showToast(`Loaded ${state.w}×${state.h}`);
    } catch (e) {
      showToast("Could not load image: " + e.message, "error");
    }
  }

  async function saveFile() {
    if (!state.fileHandle || !("createWritable" in state.fileHandle)) {
      await saveAsFile();
      return;
    }

    try {
      const mime = inferMime(state.fileHandle.name || state.fileName);
      const blob = await exportBlob({ fmt: mime, w: state.w, h: state.h });
      const writable = await state.fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      showToast("Saved");
    } catch (e) {
      showToast("Save failed: " + e.message, "error");
    }
  }

  async function saveAsFile() {
    const fmt = $("#exportFmt").value;
    if ("showSaveFilePicker" in window) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: makeEditedName(state.fileName, fmt),
          types: [
            { description: "PNG", accept: { "image/png": [".png"] } },
            { description: "JPEG", accept: { "image/jpeg": [".jpg", ".jpeg"] } },
            { description: "WebP", accept: { "image/webp": [".webp"] } },
          ],
        });
        state.fileHandle = handle;
        state.fileName = handle.name;
        const mime = inferMime(handle.name);
        const blob = await exportBlob({ fmt: mime, w: state.w, h: state.h });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        $("#fileStatus").textContent = `Saved: ${handle.name}`;
        showToast("Saved as " + handle.name);
      } catch (e) {
        if (e.name !== "AbortError") showToast("Save As failed: " + e.message, "error");
      }
    } else {
      await downloadQuick();
    }
  }

  async function pasteFromClipboard() {
    try {
      if (!navigator.clipboard || !navigator.clipboard.read) {
        showToast("Clipboard image read is unavailable in this browser", "warn");
        return;
      }

      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (!type) continue;
        const blob = await item.getType(type);
        await loadBlob(blob, "clipboard.png");
        return;
      }

      showToast("No image found in clipboard", "warn");
    } catch (e) {
      showToast("Clipboard paste failed: " + e.message, "warn");
    }
  }

  async function resetToOriginal() {
    if (!state.originalDataURL) {
      showToast("No original image to reset to", "warn");
      return;
    }
    if (!confirm("Reset to the original loaded image?")) return;
    const blob = await (await fetch(state.originalDataURL)).blob();
    await loadBlob(blob, state.fileName);
  }

  async function exportBlob(options = {}) {
    const fmt = options.fmt || $("#exportFmt").value || "image/png";
    const quality = Number($("#exportQ").value || 92) / 100;
    const w = Number(options.w || $("#exportW").value || state.w);
    const h = Number(options.h || $("#exportH").value || state.h);

    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.floor(w));
    out.height = Math.max(1, Math.floor(h));

    const outCtx = out.getContext("2d", { willReadFrequently: true });
    composite(outCtx, out.width, out.height, { white: fmt === "image/jpeg", bake: true });
    return canvasToBlob(out, fmt, quality);
  }

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  async function downloadQuick() {
    const fmt = $("#exportFmt").value;
    const blob = await exportBlob();
    downloadBlob(blob, makeEditedName(state.fileName, fmt));
    showToast("Download started");
  }

  async function downloadExport() {
    await downloadQuick();
  }

  async function copyExportToClipboard() {
    try {
      const blob = await exportBlob({ fmt: "image/png" });
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      showToast("Copied PNG to clipboard");
    } catch (e) {
      showToast("Copy failed: " + e.message, "error");
    }
  }

  function applyExportSize() {
    const w = Number($("#exportW").value);
    const h = Number($("#exportH").value);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 2 || h < 2) {
      showToast("Invalid size", "warn");
      return;
    }

    resizeDocument(w, h, true);
    renderDocument();
    renderLayerList();
    fitCanvasToView();
    pushHistory(`Resize ${w}×${h}`);
  }

  function updateImageInfo() {
    $("#imageInfo").textContent = `${state.w} × ${state.h}px`;
    $("#exportW").value = state.w;
    $("#exportH").value = state.h;
  }

  function setupExportAspect() {
    let lock = false;
    const wEl = $("#exportW");
    const hEl = $("#exportH");

    wEl.addEventListener("input", () => {
      if (lock || !$("#exportKeepRatio").checked || !state.w) return;
      lock = true;
      hEl.value = Math.max(1, Math.round((Number(wEl.value) * state.h) / state.w));
      lock = false;
    });

    hEl.addEventListener("input", () => {
      if (lock || !$("#exportKeepRatio").checked || !state.h) return;
      lock = true;
      wEl.value = Math.max(1, Math.round((Number(hEl.value) * state.w) / state.h));
      lock = false;
    });
  }

  function buildSizePresets() {
    const wrap = $("#sizeChips");
    wrap.innerHTML = "";
    for (const p of SIZE_PRESETS) {
      const chip = document.createElement("div");
      chip.className = "chip";
      chip.textContent = p.label;
      chip.onclick = () => {
        if (p.w === 0) {
          $("#exportW").value = state.w;
          $("#exportH").value = state.h;
        } else {
          $("#exportW").value = p.w;
          $("#exportH").value = p.h;
        }
      };
      wrap.appendChild(chip);
    }
  }

  function setApiStatus(text, level = "ok") {
    $("#apiStatus").textContent = text;
    const dot = $("#apiDot");
    dot.classList.remove("warn", "err");
    if (level === "warn") dot.classList.add("warn");
    if (level === "err") dot.classList.add("err");
  }

  function loadAISettings() {
    $("#apiKey").value = localStorage.getItem("xai_api_key") || "";
    $("#aiEndpoint").value = localStorage.getItem("xai_endpoint") || $("#aiEndpoint").value;
    $("#aiModel").value = localStorage.getItem("xai_model") || $("#aiModel").value;
    $("#aiMode").value = localStorage.getItem("xai_mode") || "proxy";

    try {
      state.ai.promptHistory = JSON.parse(localStorage.getItem("xai_prompt_history") || "[]");
    } catch {
      state.ai.promptHistory = [];
    }

    renderPromptChips();
    renderPromptHistory();
  }

  function saveAIKey() {
    const key = $("#apiKey").value.trim();
    if (!key) {
      showToast("Enter a key first", "warn");
      return;
    }
    localStorage.setItem("xai_api_key", key);
    showToast("API key saved locally");
  }

  function clearAIKey() {
    localStorage.removeItem("xai_api_key");
    $("#apiKey").value = "";
    showToast("API key cleared");
  }

  function savePrompt(text) {
    text = text.trim();
    if (!text) return;
    if (state.ai.promptHistory.some((p) => p.text === text)) return;

    state.ai.promptHistory.push({ id: uid(), text, starred: false, ts: Date.now() });
    if (state.ai.promptHistory.length > 100) state.ai.promptHistory.shift();

    localStorage.setItem("xai_prompt_history", JSON.stringify(state.ai.promptHistory));
    renderPromptHistory();
    renderPromptChips();
  }

  function renderPromptChips() {
    const wrap = $("#promptChips");
    wrap.innerHTML = "";
    const starred = state.ai.promptHistory
      .filter((p) => p.starred)
      .sort((a, b) => b.ts - a.ts)
      .map((p) => p.text);
    const prompts = [...starred, ...PROMPT_STARTERS].slice(0, 12);

    for (const text of prompts) {
      const chip = document.createElement("div");
      chip.className = "chip";
      chip.textContent = text;
      chip.onclick = () => {
        $("#aiPrompt").value = text;
      };
      wrap.appendChild(chip);
    }
  }

  function renderPromptHistory() {
    const wrap = $("#promptHistory");
    wrap.innerHTML = "";

    if (!state.ai.promptHistory.length) {
      wrap.innerHTML = `<p class="muted" style="text-align:center; padding:10px;">No prompts yet.</p>`;
      return;
    }

    const items = [...state.ai.promptHistory].sort(
      (a, b) => Number(b.starred) - Number(a.starred) || b.ts - a.ts
    );

    for (const p of items) {
      const row = document.createElement("div");
      row.className = "prompt-history-item";
      row.innerHTML = `
        <span class="star ${p.starred ? "on" : ""}">${p.starred ? "★" : "☆"}</span>
        <span class="text" title="${escapeHTML(p.text)}">${escapeHTML(p.text)}</span>
        <button class="icon-btn" title="Delete">✕</button>
      `;

      row.querySelector(".text").onclick = () => {
        $("#aiPrompt").value = p.text;
      };

      row.querySelector(".star").onclick = (e) => {
        e.stopPropagation();
        p.starred = !p.starred;
        localStorage.setItem("xai_prompt_history", JSON.stringify(state.ai.promptHistory));
        renderPromptHistory();
        renderPromptChips();
      };

      row.querySelector(".icon-btn").onclick = (e) => {
        e.stopPropagation();
        state.ai.promptHistory = state.ai.promptHistory.filter((x) => x.id !== p.id);
        localStorage.setItem("xai_prompt_history", JSON.stringify(state.ai.promptHistory));
        renderPromptHistory();
        renderPromptChips();
      };

      wrap.appendChild(row);
    }
  }

  async function buildAIMaskBlob() {
    if (!state.maskLayer || !maskHasPaint()) return null;

    const mask = document.createElement("canvas");
    mask.width = state.w;
    mask.height = state.h;
    const mctx = mask.getContext("2d", { willReadFrequently: true });

    mctx.fillStyle = "#ffffff";
    mctx.fillRect(0, 0, state.w, state.h);
    mctx.drawImage(state.maskLayer.canvas, 0, 0);

    const img = mctx.getImageData(0, 0, state.w, state.h);
    const d = img.data;

    for (let i = 0; i < d.length; i += 4) {
      const paintedAlpha = d[i + 3];
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = 255 - paintedAlpha;
    }

    mctx.putImageData(img, 0, 0);
    return canvasToBlob(mask, "image/png");
  }

  // xAI /v1/images/edits expects a JSON body. `image` is an ImageUrl object
  // ({ url, type }), not a file upload, and there is no `mask` field. The image
  // is sent as a base64 data URL in `image.url`.
  async function buildAIPayload(includeResponseFormat) {
    const prompt = $("#aiPrompt").value.trim();
    const n = Number($("#aiN").value || 1);
    const model = $("#aiModel").value.trim();
    const fmt = $("#aiFmt").value;

    const source = document.createElement("canvas");
    source.width = state.w;
    source.height = state.h;
    composite(source.getContext("2d", { willReadFrequently: true }), state.w, state.h, {
      white: false,
      bake: true,
    });

    const imageBlob = await canvasToBlob(source, "image/png");

    const payload = {
      model,
      prompt,
      n: clamp(n, 1, 4),
      image: {
        url: await blobToDataURL(imageBlob),
        type: "image_url",
      },
    };

    if (includeResponseFormat && fmt !== "auto") {
      payload.response_format = fmt;
    }

    return payload;
  }

  function parseAPIError(status, text) {
    try {
      const j = JSON.parse(text);
      return j?.error?.message || j?.message || `API error ${status}`;
    } catch {
      return text || `API error ${status}`;
    }
  }

  async function requestAI(includeResponseFormat) {
    const mode = $("#aiMode").value;
    const endpoint = $("#aiEndpoint").value.trim() || "https://api.x.ai/v1/images/edits";
    const key = $("#apiKey").value.trim() || localStorage.getItem("xai_api_key") || "";
    const payload = await buildAIPayload(includeResponseFormat);

    localStorage.setItem("xai_endpoint", endpoint);
    localStorage.setItem("xai_model", $("#aiModel").value.trim());
    localStorage.setItem("xai_mode", mode);

    const headers = { "Content-Type": "application/json" };
    let url = endpoint;

    if (mode === "direct") {
      if (!key) throw new Error("Direct mode requires an API key");
      headers.Authorization = "Bearer " + key;
    } else {
      url = "/api/xai/images/edits";
      headers["x-xai-endpoint"] = endpoint;
      if (key) headers["x-xai-api-key"] = key;
    }

    let res;
    try {
      res = await fetch(url, { method: "POST", headers, body: JSON.stringify(payload) });
    } catch (e) {
      if (mode === "direct") {
        throw new Error("Direct browser request failed. This is usually CORS. Use Proxy mode.");
      }
      throw new Error("Proxy request failed. Make sure the /api/xai route is reachable.");
    }

    const text = await res.text();
    if (!res.ok) throw new Error(parseAPIError(res.status, text));

    try {
      return JSON.parse(text);
    } catch {
      throw new Error("API returned non-JSON response");
    }
  }

  async function runAIEdits() {
    const prompt = $("#aiPrompt").value.trim();
    if (!prompt) {
      showToast("Enter a prompt", "warn");
      return;
    }

    setApiStatus("Editing…", "warn");
    $("#aiProgress").style.display = "block";
    $("#aiEditBtn").disabled = true;

    try {
      const includeFmt = $("#aiFmt").value !== "auto";
      let data;

      try {
        data = await requestAI(includeFmt);
      } catch (e) {
        if (includeFmt && /response_format/i.test(String(e.message))) {
          showToast("Retrying without response_format", "warn");
          data = await requestAI(false);
        } else {
          throw e;
        }
      }

      const items = Array.isArray(data?.data) ? data.data : [];
      if (!items.length) throw new Error("No images returned by API");

      state.ai.results = [];

      for (const item of items) {
        if (item.b64_json) {
          state.ai.results.push({
            url: "data:image/png;base64," + item.b64_json,
            revised_prompt: item.revised_prompt || prompt,
          });
        } else if (item.url) {
          state.ai.results.push({
            url: item.url,
            revised_prompt: item.revised_prompt || prompt,
          });
        }
      }

      if (!state.ai.results.length) throw new Error("API response did not contain b64_json or url images");

      state.ai.selectedIndex = 0;
      renderAIResults();
      savePrompt(prompt);
      setApiStatus("Ready", "ok");
      showToast(`AI returned ${state.ai.results.length} result(s)`);
    } catch (e) {
      setApiStatus("Error", "err");
      showToast(e.message || "AI edit failed", "error");
    } finally {
      $("#aiProgress").style.display = "none";
      $("#aiEditBtn").disabled = false;
    }
  }

  function renderAIResults() {
    const wrap = $("#aiResults");
    wrap.innerHTML = "";
    const count = state.ai.results.length;
    wrap.className = "ai-results grid-" + Math.min(4, Math.max(1, count));

    if (!count) {
      wrap.innerHTML = `<p class="muted" style="text-align:center; padding:20px 0;">No results yet.</p>`;
      return;
    }

    state.ai.results.forEach((r, i) => {
      const card = document.createElement("div");
      card.className = "ai-result" + (i === state.ai.selectedIndex ? " selected" : "");
      card.innerHTML = `
        <img src="${escapeHTML(r.url)}" alt="AI result ${i + 1}">
        <div class="meta">Variation ${i + 1}${
        r.revised_prompt ? " · " + escapeHTML(r.revised_prompt.slice(0, 46)) : ""
      }</div>
      `;
      card.onclick = () => {
        state.ai.selectedIndex = i;
        renderAIResults();
      };
      wrap.appendChild(card);
    });
  }

  async function urlToLoadableDataURL(url) {
    if (String(url).startsWith("data:")) return url;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Could not download result URL");
    return blobToDataURL(await res.blob());
  }

  async function adoptSelectedResult() {
    const r = state.ai.results[state.ai.selectedIndex];
    if (!r) {
      showToast("Select a result first", "warn");
      return;
    }

    try {
      const dataURL = await urlToLoadableDataURL(r.url);
      const img = await loadImage(dataURL);

      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;

      if (iw !== state.w || ih !== state.h) {
        resizeDocument(iw, ih, true);
      }

      const l = new Layer("AI: " + ($("#aiPrompt").value.trim() || "edit").slice(0, 28), state.w, state.h);
      l.ctx.drawImage(img, 0, 0, state.w, state.h);

      state.layers.push(l);
      state.activeId = l.id;
      renderLayerList();
      renderDocument();
      fitCanvasToView();
      updateImageInfo();
      pushHistory("Adopt AI result");
      showToast("AI result added as top layer");
    } catch (e) {
      showToast("Could not adopt result: " + e.message, "error");
    }
  }

  function openCompare() {
    const r = state.ai.results[state.ai.selectedIndex];
    if (!r) {
      showToast("Run an AI edit first", "warn");
      return;
    }

    const before = document.createElement("canvas");
    before.width = state.w;
    before.height = state.h;
    composite(before.getContext("2d"), state.w, state.h, { white: false, bake: true });

    $("#compareBefore").src = before.toDataURL("image/png");
    $("#compareAfter").src = r.url;
    $("#compareAfter").style.clipPath = "inset(0 0 0 50%)";
    $("#compareHandle").style.left = "50%";
    $("#compareModal").classList.add("show");
  }

  function setupCompare() {
    const handle = $("#compareHandle");
    const stageEl = $("#compareStage");
    let dragging = false;

    function move(clientX) {
      const r = stageEl.getBoundingClientRect();
      const x = clamp(clientX - r.left, 0, r.width);
      const pct = (x / r.width) * 100;
      handle.style.left = pct + "%";
      $("#compareAfter").style.clipPath = `inset(0 0 0 ${pct}%)`;
    }

    handle.addEventListener("pointerdown", (e) => {
      dragging = true;
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener("pointermove", (e) => {
      if (dragging) move(e.clientX);
    });

    handle.addEventListener("pointerup", () => {
      dragging = false;
    });

    $("#closeCompare").onclick = () => $("#compareModal").classList.remove("show");
    $("#compareModal").addEventListener("click", (e) => {
      if (e.target === $("#compareModal")) $("#compareModal").classList.remove("show");
    });
  }

  function setupDragDrop() {
    ["dragenter", "dragover"].forEach((evt) => {
      viewport.addEventListener(evt, (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      });
    });

    viewport.addEventListener("drop", async (e) => {
      e.preventDefault();
      const f = e.dataTransfer.files?.[0];
      if (f && f.type.startsWith("image/")) await loadBlob(f, f.name);
      else showToast("Drop a valid image file", "warn");
    });
  }

  function buildCommandPalette() {
    return [
      { label: "Open image", hint: "⌘O", run: openImage },
      { label: "Paste image", run: pasteFromClipboard },
      { label: "Save", hint: "⌘S", run: saveFile },
      { label: "Save As", hint: "⇧⌘S", run: saveAsFile },
      { label: "Download export", run: downloadExport },
      { label: "Copy export PNG", run: copyExportToClipboard },
      { label: "Undo", hint: "⌘Z", run: undo },
      { label: "Redo", hint: "⇧⌘Z", run: redo },
      { label: "Add layer", run: () => { addLayer(); pushHistory("Add layer"); } },
      { label: "Duplicate layer", hint: "⌘J", run: duplicateLayer },
      { label: "Delete layer", run: deleteLayer },
      { label: "Merge down", run: mergeDown },
      { label: "Flatten image", run: flattenAll },
      { label: "Apply crop", hint: "Enter", run: applyCrop },
      { label: "Rotate 90° left", run: () => rotateDocument(-1) },
      { label: "Rotate 90° right", run: () => rotateDocument(1) },
      { label: "Clear AI mask", run: clearMask },
      { label: "Fit canvas", hint: "⌘0", run: fitCanvasToView },
      { label: "Zoom 100%", hint: "⌘1", run: zoom100 },
      { label: "Toggle grid", run: toggleGrid },
      { label: "Toggle rulers", run: toggleRulers },
      { label: "Run AI edit", run: runAIEdits },
      { label: "Adopt AI result", run: adoptSelectedResult },
      ...Object.keys(PRESETS).map((name) => ({ label: `Apply preset: ${name}`, run: () => applyPreset(name) })),
      ...["move", "draw", "erase", "rect", "ellipse", "arrow", "text", "crop", "redact", "mask", "eyedrop", "pan"].map(
        (t) => ({
          label: `Select tool: ${t}`,
          run: () => setTool(t),
        })
      ),
    ];
  }

  let COMMANDS = [];

  function openCmd() {
    COMMANDS = buildCommandPalette();
    $("#cmdPalette").classList.add("show");
    $("#cmdInput").value = "";
    renderCmdList("");
    setTimeout(() => $("#cmdInput").focus(), 30);
  }

  function closeCmd() {
    $("#cmdPalette").classList.remove("show");
  }

  function renderCmdList(filter) {
    const list = $("#cmdList");
    list.innerHTML = "";
    const q = filter.toLowerCase().trim();
    const matches = COMMANDS.filter((c) => c.label.toLowerCase().includes(q)).slice(0, 80);

    matches.forEach((cmd, i) => {
      const row = document.createElement("div");
      row.className = "cmd-item" + (i === 0 ? " active" : "");
      row.innerHTML = `<span>${escapeHTML(cmd.label)}</span><span class="hint">${escapeHTML(cmd.hint || "")}</span>`;
      row.onclick = () => {
        closeCmd();
        cmd.run();
      };
      list.appendChild(row);
    });
  }

  function setupCmd() {
    $("#cmdBtn").onclick = openCmd;
    $("#cmdOpenBtn").onclick = openCmd;

    $("#cmdInput").addEventListener("input", (e) => renderCmdList(e.target.value));

    $("#cmdInput").addEventListener("keydown", (e) => {
      const items = $$(".cmd-item");
      const active = items.findIndex((x) => x.classList.contains("active"));

      if (e.key === "Escape") {
        e.preventDefault();
        closeCmd();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (!items.length) return;
        items[active]?.classList.remove("active");
        const next = items[(active + 1) % items.length];
        next.classList.add("active");
        next.scrollIntoView({ block: "nearest" });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        items[active]?.classList.remove("active");
        const next = items[(active - 1 + items.length) % items.length];
        next.classList.add("active");
        next.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        items.find((x) => x.classList.contains("active"))?.click();
      }
    });

    on(document, "pointerdown", (e) => {
      const pal = $("#cmdPalette");
      if (pal.classList.contains("show") && !pal.contains(e.target) && e.target !== $("#cmdBtn")) closeCmd();
    });
  }

  function toggleGrid() {
    state.showGrid = !state.showGrid;
    gridOverlay.classList.toggle("show", state.showGrid);
    if (state.showGrid) drawGrid();
  }

  function toggleRulers() {
    state.showRulers = !state.showRulers;
    $("#rulerTop").classList.toggle("show", state.showRulers);
    $("#rulerLeft").classList.toggle("show", state.showRulers);
    if (state.showRulers) drawRulers();
  }

  function setupTabs() {
    $$(".tab-btn").forEach((btn) => {
      btn.onclick = () => {
        const tab = btn.dataset.tab;
        $$(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        $$(".panel").forEach((p) => p.classList.toggle("active", p.dataset.panel === tab));
      };
    });
  }

  function linkRange(rangeSel, numSel, setter) {
    const r = $(rangeSel);
    const n = $(numSel);

    r.addEventListener("input", () => {
      n.value = r.value;
      setter(Number(r.value));
    });

    n.addEventListener("input", () => {
      r.value = n.value;
      setter(Number(n.value));
    });
  }

  function wireControls() {
    $("#openBtn").onclick = openImage;
    $("#pasteBtn").onclick = pasteFromClipboard;
    $("#saveBtn").onclick = saveFile;
    $("#saveAsBtn").onclick = saveAsFile;
    $("#downloadBtn").onclick = downloadQuick;
    $("#resetBtn").onclick = resetToOriginal;

    fileInput.onchange = async () => {
      const f = fileInput.files?.[0];
      if (f) await loadBlob(f, f.name);
      fileInput.value = "";
    };

    $("#undoBtn").onclick = undo;
    $("#redoBtn").onclick = redo;

    $$(".tool-btn").forEach((b) => {
      b.onclick = () => setTool(b.dataset.tool);
    });

    $("#colorInput").oninput = (e) => {
      state.brush.color = e.target.value;
    };
    linkRange("#sizeRange", "#sizeNum", (v) => {
      state.brush.size = clamp(v, 1, 500);
    });
    linkRange("#hardnessRange", "#hardnessNum", (v) => {
      state.brush.hardness = clamp(v, 0, 100);
    });
    linkRange("#opacityRange", "#opacityNum", (v) => {
      state.brush.opacity = clamp(v, 1, 100);
    });
    linkRange("#exportQRange", "#exportQ", () => {});

    $("#fillShape").onchange = (e) => {
      state.shape.fill = e.target.checked;
    };
    $("#aspectLock").onchange = (e) => {
      state.shape.aspectLock = e.target.checked;
    };
    $("#textInput").oninput = (e) => {
      state.text.content = e.target.value;
    };
    $("#fontSizeInput").oninput = (e) => {
      state.text.size = Number(e.target.value) || 36;
    };
    $("#fontWeight").onchange = (e) => {
      state.text.weight = e.target.value;
    };

    $("#toggleGrid").onclick = toggleGrid;
    $("#toggleRulers").onclick = toggleRulers;
    $("#fitBtn").onclick = fitCanvasToView;
    $("#zoom100Btn").onclick = zoom100;
    $("#applyCropBtn").onclick = applyCrop;
    $("#rotateLeftBtn").onclick = () => rotateDocument(-1);
    $("#rotateRightBtn").onclick = () => rotateDocument(1);
    $("#clearMaskBtn").onclick = clearMask;
    $("#flattenBtn").onclick = flattenAll;

    $("#zoomInBtn").onclick = () => zoomTo(state.zoom * 1.25);
    $("#zoomOutBtn").onclick = () => zoomTo(state.zoom / 1.25);
    $("#zoomFitBtn").onclick = fitCanvasToView;

    $("#addLayerBtn").onclick = () => {
      addLayer();
      pushHistory("Add layer");
    };
    $("#dupLayerBtn").onclick = duplicateLayer;
    $("#delLayerBtn").onclick = deleteLayer;
    $("#upLayerBtn").onclick = () => moveLayer(1);
    $("#downLayerBtn").onclick = () => moveLayer(-1);
    $("#mergeDownBtn").onclick = mergeDown;

    $("#layerName").addEventListener("change", (e) => {
      const l = activeLayer();
      if (!l) return;
      l.name = e.target.value.trim() || l.name;
      renderLayerList();
      pushHistory("Rename layer");
    });

    const setLayerOpacity = (value) => {
      const l = activeLayer();
      if (!l) return;
      l.opacity = clamp(Number(value), 0, 100) / 100;
      $("#layerOpacity").value = Math.round(l.opacity * 100);
      $("#layerOpacityRange").value = Math.round(l.opacity * 100);
      renderDocument();
      renderLayerList();
    };

    $("#layerOpacity").addEventListener("input", (e) => setLayerOpacity(e.target.value));
    $("#layerOpacityRange").addEventListener("input", (e) => setLayerOpacity(e.target.value));
    $("#layerOpacity").addEventListener("change", () => pushHistory("Layer opacity"));
    $("#layerOpacityRange").addEventListener("change", () => pushHistory("Layer opacity"));

    $("#layerBlend").addEventListener("change", (e) => {
      const l = activeLayer();
      if (!l) return;
      l.blend = e.target.value;
      renderDocument();
      pushHistory("Blend mode");
    });

    $("#resetAdjBtn").onclick = resetAdjustments;
    $("#bakeAdjBtn").onclick = bakeAdjustments;

    $("#saveKeyBtn").onclick = saveAIKey;
    $("#clearKeyBtn").onclick = clearAIKey;
    $("#aiEditBtn").onclick = runAIEdits;
    $("#adoptResultBtn").onclick = adoptSelectedResult;
    $("#compareBtn").onclick = openCompare;

    $("#exportDownloadBtn").onclick = downloadExport;
    $("#exportCopyBtn").onclick = copyExportToClipboard;
    $("#exportApplyBtn").onclick = applyExportSize;

    setupExportAspect();
  }

  function wireCanvasEvents() {
    on(viewport, "pointerdown", onPointerDown);
    on(viewport, "pointermove", onPointerMove);
    on(viewport, "pointerup", onPointerUp);
    on(viewport, "pointercancel", onPointerUp);

    const wheelHandler = (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0015);
      const r = viewport.getBoundingClientRect();
      zoomTo(state.zoom * factor, e.clientX - r.left, e.clientY - r.top);
    };
    viewport.addEventListener("wheel", wheelHandler, { passive: false });
    tracked.push(() => viewport.removeEventListener("wheel", wheelHandler, { passive: false }));

    on(window, "keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);
      if (e.code === "Space" && !inField && !e.repeat) {
        e.preventDefault();
        state.spaceHeld = true;
        viewport.style.cursor = "grab";
      }
    });

    on(window, "keyup", (e) => {
      if (e.code === "Space") {
        state.spaceHeld = false;
        if (!state.panning) setTool(state.tool);
      }
    });
  }

  function wireShortcuts() {
    on(window, "keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const inField = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (mod && k === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if (mod && k === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && k === "s") {
        e.preventDefault();
        e.shiftKey ? saveAsFile() : saveFile();
        return;
      }
      if (mod && k === "o") {
        e.preventDefault();
        openImage();
        return;
      }
      if (mod && k === "j") {
        e.preventDefault();
        duplicateLayer();
        return;
      }
      if (mod && k === "k") {
        e.preventDefault();
        $("#cmdPalette").classList.contains("show") ? closeCmd() : openCmd();
        return;
      }
      if (mod && k === "0") {
        e.preventDefault();
        fitCanvasToView();
        return;
      }
      if (mod && k === "1") {
        e.preventDefault();
        zoom100();
        return;
      }

      if (inField) return;

      if (k === "enter" && state.tool === "crop") {
        e.preventDefault();
        applyCrop();
        return;
      }

      if (k === "escape") {
        state.cropRect = null;
        state.dragging = false;
        state.moveSnapshot = null;
        clearOverlay();
        closeCmd();
        $("#compareModal").classList.remove("show");
        const cropBar = $("#cropApplyBar");
        if (cropBar) cropBar.style.display = "none";
        return;
      }

      const toolMap = {
        v: "move",
        b: "draw",
        e: "erase",
        r: "rect",
        o: "ellipse",
        a: "arrow",
        t: "text",
        c: "crop",
        x: "redact",
        m: "mask",
        i: "eyedrop",
        h: "pan",
      };

      if (toolMap[k]) {
        setTool(toolMap[k]);
        return;
      }

      if (k === "+" || k === "=") zoomTo(state.zoom * 1.25);
      if (k === "-") zoomTo(state.zoom / 1.25);
      if (k === "[") {
        state.brush.size = clamp(state.brush.size - 2, 1, 500);
        $("#sizeRange").value = state.brush.size;
        $("#sizeNum").value = state.brush.size;
      }
      if (k === "]") {
        state.brush.size = clamp(state.brush.size + 2, 1, 500);
        $("#sizeRange").value = state.brush.size;
        $("#sizeNum").value = state.brush.size;
      }
    });
  }

  function initBlankDocument() {
    setCanvasSize(1200, 800);

    const bg = new Layer("Background", state.w, state.h);
    bg.ctx.fillStyle = "#ffffff";
    bg.ctx.fillRect(0, 0, state.w, state.h);
    bg.ctx.fillStyle = "#111827";
    bg.ctx.font = "700 38px system-ui, sans-serif";
    bg.ctx.fillText("Open, paste, or drop an image to begin", 60, 120);
    bg.ctx.fillStyle = "#64748b";
    bg.ctx.font = "20px system-ui, sans-serif";
    bg.ctx.fillText("Layers · Masks · AI inpainting · Adjustments · Export presets", 60, 170);

    state.layers = [bg];
    state.activeId = bg.id;
    state.history = { entries: [], pointer: -1, max: 30, restoring: false };

    renderLayerList();
    renderDocument();
    updateImageInfo();
    fitCanvasToView();
    pushHistory("New document");
  }

  function bootstrap() {
    buildAdjustSliders();
    buildPresetChips();
    buildSizePresets();
    setupTabs();
    setupDragDrop();
    setupCompare();
    setupCmd();
    wireControls();
    wireCanvasEvents();
    wireShortcuts();
    loadAISettings();
    initBlankDocument();
    setTool("move");

    on(window, "resize", () => {
      applyTransform();
      renderPreview();
      if (state.showRulers) drawRulers();
    });

    // eslint-disable-next-line no-console
    console.log("Studio initialized");
  }

  bootstrap();

  return {
    destroy() {
      tracked.forEach((off) => {
        try {
          off();
        } catch {}
      });
      tracked.length = 0;
    },
  };
}
