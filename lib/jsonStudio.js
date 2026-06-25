// Pure helpers for the JSON Studio tool. No DOM, no React.

export const SAMPLE = {
  user: {
    id: 4821,
    name: "Ada Lovelace",
    active: true,
    roles: ["admin", "editor"],
    address: { city: "London", zip: "EC1A", geo: { lat: 51.5072, lng: -0.1276 } },
    projects: [
      { id: 1, title: "Analytical Engine", stars: 1200, tags: ["math", "history"] },
      { id: 2, title: "Notes G", stars: 87, tags: ["algorithms"] },
    ],
    meta: null,
  },
  count: 2,
  generatedAt: "1843-10-01T00:00:00Z",
};

// Parse JSON, returning a normalized result with line/column on failure.
export function parseJson(text) {
  if (!text || !text.trim()) {
    return { ok: false, value: undefined, empty: true, error: null };
  }
  try {
    return { ok: true, value: JSON.parse(text), error: null };
  } catch (e) {
    return { ok: false, value: undefined, error: locateError(text, e) };
  }
}

function locateError(text, e) {
  const msg = String(e.message || "Invalid JSON");
  let line = null;
  let column = null;

  // Newer V8: "... in JSON at position 123 (line 5 column 3)"
  const lc = msg.match(/line (\d+) column (\d+)/i);
  if (lc) {
    line = Number(lc[1]);
    column = Number(lc[2]);
  } else {
    const pos = msg.match(/position (\d+)/i);
    if (pos) {
      const idx = Number(pos[1]);
      const upto = text.slice(0, idx);
      line = upto.split("\n").length;
      column = idx - upto.lastIndexOf("\n");
    }
  }

  const clean = msg.replace(/\s*in JSON at position \d+.*/i, "").trim() || msg;
  return { message: clean, line, column };
}

export function beautify(value, indent) {
  return JSON.stringify(value, null, indent);
}

export function minify(value) {
  return JSON.stringify(value);
}

export function valueType(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v; // object, string, number, boolean
}

export function isContainer(v) {
  return v !== null && typeof v === "object";
}

export function childCount(v) {
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === "object") return Object.keys(v).length;
  return 0;
}

// Stable, human-readable path id. e.g. root.user.address.city / root.items[0].name
export function pathId(path) {
  let s = "root";
  for (const seg of path) {
    if (typeof seg === "number") s += `[${seg}]`;
    else s += `.${seg}`;
  }
  return s;
}

// Compact path without the "root" prefix for display in the sidebar.
export function displayPath(path) {
  if (!path.length) return "(root)";
  const id = pathId(path);
  return id.replace(/^root\.?/, "");
}

export function getAtPath(root, path) {
  let cur = root;
  for (const seg of path) {
    if (cur == null) return undefined;
    cur = cur[seg];
  }
  return cur;
}

export function cloneDeep(v) {
  if (v === undefined) return undefined;
  return JSON.parse(JSON.stringify(v));
}

// Immutable set: returns a new root with the node at `path` replaced.
export function setAtPath(root, path, newValue) {
  if (!path.length) return newValue;
  const next = cloneDeep(root);
  let cur = next;
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i]];
  cur[path[path.length - 1]] = newValue;
  return next;
}

export function deleteAtPath(root, path) {
  if (!path.length) return root;
  const next = cloneDeep(root);
  let cur = next;
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i]];
  const last = path[path.length - 1];
  if (Array.isArray(cur)) cur.splice(last, 1);
  else delete cur[last];
  return next;
}

export function duplicateAtPath(root, path) {
  if (!path.length) return root;
  const next = cloneDeep(root);
  let parent = next;
  for (let i = 0; i < path.length - 1; i++) parent = parent[path[i]];
  const last = path[path.length - 1];
  if (Array.isArray(parent)) {
    parent.splice(last + 1, 0, cloneDeep(parent[last]));
  } else {
    const newKey = uniqueKey(parent, last + "_copy");
    parent[newKey] = cloneDeep(parent[last]);
  }
  return next;
}

function uniqueKey(obj, base) {
  let k = base;
  let i = 2;
  while (Object.prototype.hasOwnProperty.call(obj, k)) k = `${base}${i++}`;
  return k;
}

// Reorder a child within its parent container (arrays + objects).
export function reorderChild(root, parentPath, fromIndex, toIndex) {
  const next = cloneDeep(root);
  let parent = next;
  for (const seg of parentPath) parent = parent[seg];

  if (Array.isArray(parent)) {
    const [moved] = parent.splice(fromIndex, 1);
    parent.splice(toIndex, 0, moved);
  } else {
    const keys = Object.keys(parent);
    const [movedKey] = keys.splice(fromIndex, 1);
    keys.splice(toIndex, 0, movedKey);
    const rebuilt = {};
    for (const k of keys) rebuilt[k] = parent[k];
    // mutate in place to preserve reference chain
    for (const k of Object.keys(parent)) delete parent[k];
    Object.assign(parent, rebuilt);
  }
  return next;
}

export function renameKeyAtPath(root, path, newKey) {
  if (!path.length) return root;
  const next = cloneDeep(root);
  let parent = next;
  for (let i = 0; i < path.length - 1; i++) parent = parent[path[i]];
  const oldKey = path[path.length - 1];
  if (Array.isArray(parent) || oldKey === newKey) return next;
  if (Object.prototype.hasOwnProperty.call(parent, newKey)) return null; // collision
  // rebuild to keep key order
  const rebuilt = {};
  for (const k of Object.keys(parent)) {
    if (k === oldKey) rebuilt[newKey] = parent[k];
    else rebuilt[k] = parent[k];
  }
  for (const k of Object.keys(parent)) delete parent[k];
  Object.assign(parent, rebuilt);
  return next;
}

export function addChild(root, parentPath, key, value) {
  const next = cloneDeep(root);
  let parent = next;
  for (const seg of parentPath) parent = parent[seg];
  if (Array.isArray(parent)) {
    parent.push(value);
  } else {
    parent[uniqueKey(parent, key || "newKey")] = value;
  }
  return next;
}

// Interpret a raw edit string into a typed JSON scalar.
export function coerceScalar(raw) {
  const t = raw.trim();
  if (t === "true") return true;
  if (t === "false") return false;
  if (t === "null") return null;
  if (t !== "" && !isNaN(Number(t)) && /^-?\d/.test(t)) return Number(t);
  return raw; // string
}

// Walk the tree collecting every container path id (for expand-all).
export function allContainerPaths(root) {
  const out = [];
  (function walk(v, path) {
    if (!isContainer(v)) return;
    out.push(pathId(path));
    if (Array.isArray(v)) v.forEach((c, i) => walk(c, [...path, i]));
    else for (const k of Object.keys(v)) walk(v[k], [...path, k]);
  })(root, []);
  return out;
}

// Search: returns { matches:Set<pathId>, ancestors:Set<pathId>, count }.
export function searchTree(root, query) {
  const q = query.trim().toLowerCase();
  const matches = new Set();
  const ancestors = new Set();
  if (!q) return { matches, ancestors, count: 0 };

  (function walk(v, path, keyName) {
    const keyHit = keyName != null && String(keyName).toLowerCase().includes(q);
    let valHit = false;
    if (!isContainer(v)) {
      valHit = String(v).toLowerCase().includes(q);
    }
    if (keyHit || valHit) {
      matches.add(pathId(path));
      for (let i = 0; i < path.length; i++) ancestors.add(pathId(path.slice(0, i)));
    }
    if (Array.isArray(v)) v.forEach((c, i) => walk(c, [...path, i], i));
    else if (isContainer(v)) for (const k of Object.keys(v)) walk(v[k], [...path, k], k);
  })(root, [], null);

  return { matches, ancestors, count: matches.size };
}

// ---- syntax highlight for the editor overlay ----
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
function esc(s) {
  return s.replace(/[&<>]/g, (c) => ESC[c]);
}

const HL_RE =
  /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false)\b|\bnull\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|([{}\[\],:])/g;

export function highlightJson(text) {
  let out = "";
  let last = 0;
  let m;
  HL_RE.lastIndex = 0;
  while ((m = HL_RE.exec(text))) {
    out += esc(text.slice(last, m.index));
    if (m[1] != null) {
      // string; m[2] present => it is a key (followed by colon)
      if (m[2] != null) {
        out += `<span class="tok-key">${esc(m[1])}</span>${esc(m[2])}`;
      } else {
        out += `<span class="tok-string">${esc(m[1])}</span>`;
      }
    } else if (m[3] != null) {
      out += `<span class="tok-bool">${esc(m[3])}</span>`;
    } else if (m[4] != null) {
      out += `<span class="tok-number">${esc(m[4])}</span>`;
    } else if (m[5] != null) {
      out += `<span class="tok-punct">${esc(m[5])}</span>`;
    } else {
      // the literal null branch (no capture group)
      out += `<span class="tok-null">${esc(m[0])}</span>`;
    }
    last = HL_RE.lastIndex;
  }
  out += esc(text.slice(last));
  return out;
}

// Build a standalone HTML export with annotations rendered inline.
export function buildHtmlExport(value, annotations) {
  const indent = "  ";
  const annoByPath = annotations; // { pathId: note }

  function render(v, path, depth) {
    const pad = indent.repeat(depth);
    const id = pathId(path);
    const note = annoByPath[id];
    const noteHtml = note
      ? ` <span class="anno" title="${escAttr(note)}">💬 ${esc(note)}</span>`
      : "";

    if (Array.isArray(v)) {
      if (!v.length) return `[]${noteHtml}`;
      const items = v
        .map((c, i) => `${indent.repeat(depth + 1)}${render(c, [...path, i], depth + 1)}`)
        .join(",\n");
      return `[${noteHtml}\n${items}\n${pad}]`;
    }
    if (v && typeof v === "object") {
      const keys = Object.keys(v);
      if (!keys.length) return `{}${noteHtml}`;
      const items = keys
        .map((k) => {
          const childPath = [...path, k];
          const cNote = annoByPath[pathId(childPath)];
          const cNoteHtml = cNote
            ? ` <span class="anno" title="${escAttr(cNote)}">💬 ${esc(cNote)}</span>`
            : "";
          return `${indent.repeat(depth + 1)}<span class="key">"${esc(k)}"</span>: ${render(
            v[k],
            childPath,
            depth + 1
          )}${cNoteHtml}`;
        })
        .join(",\n");
      return `{${noteHtml}\n${items}\n${pad}}`;
    }
    const cls = valueType(v);
    const text = typeof v === "string" ? `"${esc(v)}"` : esc(String(v));
    return `<span class="${cls}">${text}</span>`;
  }

  const body = render(value, [], 0);
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>JSON export</title>
<style>
  body{background:#07101e;color:#e7eefc;font-family:ui-monospace,Menlo,monospace;font-size:13px;padding:24px;line-height:1.6}
  pre{white-space:pre-wrap;word-break:break-word}
  .key{color:#7dd3fc}.string{color:#86efac}.number{color:#fca5a5}.boolean{color:#c4b5fd}.null{color:#94a3b8}
  .anno{background:rgba(245,158,11,.18);color:#fcd34d;border-radius:4px;padding:0 5px;font-style:italic}
  h1{font-size:16px;font-family:Inter,system-ui,sans-serif}
</style></head>
<body><h1>JSON export with annotations</h1><pre>${body}</pre></body></html>`;
}

function escAttr(s) {
  return String(s).replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
