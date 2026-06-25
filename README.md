# quick-tools

A small Next.js (pages router) app bundling browser tools.

## Tools

1. **JSON → CSV / Excel** (`/json-converter`) — paste or upload JSON, preview as a
   table, export to CSV or XLSX. Nested objects flatten to dotted columns.
2. **Image Editor** (`/image-editor`) — a full canvas studio adapted from
   `AI-image.html`: layers, masks, adjustments, shapes, crop/redact, history,
   export presets, and AI inpainting via xAI Grok Imagine.

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Image editor architecture

The original single-file HTML app was split into a proper component structure:

- `components/image-editor/ImageEditor.js` — orchestrator; mounts the engine.
- `components/image-editor/{LeftSidebar,CanvasMain,RightInspector,Overlays}.js`
  — declarative JSX for the layout (ids/classes preserved).
- `components/image-editor/editorEngine.js` — the imperative canvas engine,
  ported into `createStudioEditor(root)`; selectors are scoped to the component
  root and all global listeners are cleaned up on unmount.
- `styles/imageEditor.css` — the original styles, scoped under `.studio-root`.

### AI edits

The editor's **Proxy** mode posts to `/api/xai/images/edits`
(`pages/api/xai/images/edits.js`), which forwards the JSON body to the xAI
endpoint. Provide a key in the AI panel (stored in `localStorage`) or set
`XAI_API_KEY` in the environment for the server to use.
