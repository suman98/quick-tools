import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  SAMPLE,
  parseJson,
  beautify,
  minify,
  valueType,
  isContainer,
  childCount,
  pathId,
  displayPath,
  setAtPath,
  deleteAtPath,
  duplicateAtPath,
  reorderChild,
  renameKeyAtPath,
  addChild,
  coerceScalar,
  allContainerPaths,
  searchTree,
  highlightJson,
  buildHtmlExport,
} from "@/lib/jsonStudio";

const PAGE = 100; // lazy-render chunk size for big containers
const HL_LIMIT = 150000; // disable live highlight above this length
const ANNO_KEY = "json-studio-annotations";
const THEME_KEY = "json-studio-theme";

/* ----------------------------- Tree node ----------------------------- */
function TreeNode({ value, path, keyName, index, parentPath, depth, ctx }) {
  const id = pathId(path);
  const type = valueType(value);
  const container = isContainer(value);
  const open = ctx.expanded.has(id);
  const isMatch = ctx.search.matches.has(id);
  const note = ctx.annotations[id]?.note;

  const rowRef = useRef(null);
  useEffect(() => {
    ctx.registerRef(id, rowRef.current);
    return () => ctx.registerRef(id, null);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const editing = ctx.editing && ctx.editing.id === id ? ctx.editing : null;
  const draggable = keyName !== undefined && keyName !== null;

  const onDragStart = (e) => {
    e.stopPropagation();
    ctx.dragRef.current = { fromIndex: index, parentId: pathId(parentPath) };
    e.dataTransfer.effectAllowed = "move";
  };
  const onDragOver = (e) => {
    const d = ctx.dragRef.current;
    if (d && d.parentId === pathId(parentPath) && d.fromIndex !== index) {
      e.preventDefault();
      ctx.setDragOver(id);
    }
  };
  const onDrop = (e) => {
    const d = ctx.dragRef.current;
    ctx.setDragOver(null);
    if (d && d.parentId === pathId(parentPath) && d.fromIndex !== index) {
      e.preventDefault();
      ctx.reorder(parentPath, d.fromIndex, index);
    }
    ctx.dragRef.current = null;
  };

  const keyEl = draggable ? (
    editing && editing.kind === "key" ? (
      <input
        className="js-edit-input"
        autoFocus
        defaultValue={String(keyName)}
        onBlur={(e) => ctx.commitKey(path, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.target.blur();
          if (e.key === "Escape") ctx.cancelEdit();
        }}
      />
    ) : (
      <>
        <span
          className="js-key"
          onDoubleClick={() => typeof keyName === "string" && ctx.startEdit(id, "key")}
        >
          {hl(typeof keyName === "string" ? `"${keyName}"` : `${keyName}`, ctx.search.q)}
        </span>
        <span className="js-colon">:</span>
      </>
    )
  ) : null;

  const valueEl = container ? (
    <span className="js-size" onClick={() => ctx.toggle(id)} style={{ cursor: "pointer" }}>
      {type === "array" ? `[${childCount(value)}]` : `{${childCount(value)}}`}
      {!open && childCount(value) > 0 && <span className="js-preview">{summarize(value)}</span>}
    </span>
  ) : editing && editing.kind === "value" ? (
    <input
      className="js-edit-input"
      autoFocus
      defaultValue={type === "string" ? value : String(value)}
      onBlur={(e) => ctx.commitValue(path, e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.target.blur();
        if (e.key === "Escape") ctx.cancelEdit();
      }}
    />
  ) : (
    <span className={`js-val ${type}`} onClick={() => ctx.startEdit(id, "value")} title="Click to edit">
      {hl(type === "string" ? `"${value}"` : String(value), ctx.search.q)}
    </span>
  );

  return (
    <div className="js-node" style={{ paddingLeft: depth ? 14 : 0 }}>
      <div
        ref={rowRef}
        className={`js-row${ctx.flashId === id ? " flash" : ""}${ctx.dragOver === id ? " dragover" : ""}`}
        draggable={draggable}
        onDragStart={draggable ? onDragStart : undefined}
        onDragOver={draggable ? onDragOver : undefined}
        onDrop={draggable ? onDrop : undefined}
        onDragEnd={() => ctx.setDragOver(null)}
      >
        {draggable && (
          <span className="js-grip" title="Drag to reorder">
            ⋮⋮
          </span>
        )}
        <button className={`js-toggle${container ? "" : " leaf"}`} onClick={() => container && ctx.toggle(id)}>
          {container ? (open ? "▾" : "▸") : "•"}
        </button>
        {keyEl}
        {valueEl}

        <span className="js-actions">
          <button
            className={`js-act${note ? " has-note" : ""}`}
            title={note ? "Edit annotation" : "Add annotation"}
            onClick={() => ctx.toggleNote(id)}
          >
            💬
          </button>
          {container && (
            <button className="js-act" title="Add child" onClick={() => ctx.addChild(path, value)}>
              ＋
            </button>
          )}
          {draggable && (
            <>
              <button className="js-act" title="Duplicate" onClick={() => ctx.duplicate(path)}>
                ⧉
              </button>
              <button className="js-act danger" title="Delete" onClick={() => ctx.remove(path)}>
                ✕
              </button>
            </>
          )}
        </span>
      </div>

      {ctx.openNote === id && (
        <div className="js-note-box">
          <textarea
            autoFocus
            defaultValue={note || ""}
            placeholder="Annotation for this node…"
            ref={(el) => (ctx.noteDraftRef.current = el)}
          />
          <div className="js-note-row">
            {note && (
              <button className="js-btn danger" onClick={() => ctx.deleteNote(id)}>
                Delete
              </button>
            )}
            <button className="js-btn" onClick={() => ctx.toggleNote(null)}>
              Cancel
            </button>
            <button className="js-btn primary" onClick={() => ctx.saveNote(id, path)}>
              Save
            </button>
          </div>
        </div>
      )}

      {container && open && <Children value={value} path={path} depth={depth + 1} ctx={ctx} />}
    </div>
  );
}

function Children({ value, path, depth, ctx }) {
  const id = pathId(path);
  const isArr = Array.isArray(value);
  const keys = isArr ? value.map((_, i) => i) : Object.keys(value);
  const limit = ctx.visible[id] || PAGE;
  const shown = keys.slice(0, limit);

  return (
    <>
      {shown.map((k, i) => (
        <TreeNode
          key={isArr ? i : k}
          value={value[k]}
          path={[...path, k]}
          keyName={k}
          index={i}
          parentPath={path}
          depth={depth}
          ctx={ctx}
        />
      ))}
      {keys.length > limit && (
        <button className="js-showmore" onClick={() => ctx.showMore(id, keys.length)}>
          Show {Math.min(PAGE, keys.length - limit)} more… ({keys.length - limit} hidden)
        </button>
      )}
    </>
  );
}

/* highlight a matched substring inside tree text */
function hl(text, q) {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

function summarize(v) {
  if (Array.isArray(v)) return ` ${v.length} item${v.length === 1 ? "" : "s"}`;
  const keys = Object.keys(v);
  return ` ${keys.slice(0, 3).join(", ")}${keys.length > 3 ? "…" : ""}`;
}

/* ----------------------------- Main ----------------------------- */
export default function JsonConverter() {
  const initial = useMemo(() => beautify(SAMPLE, 2), []);
  const [text, setText] = useState(initial);
  const [data, setData] = useState(SAMPLE);
  const [error, setError] = useState(null);
  const [indent, setIndent] = useState(2);
  const [view, setView] = useState("code"); // code | tree
  const [theme, setTheme] = useState("dark");

  const [expanded, setExpanded] = useState(() => new Set(["root", "root.user"]));
  const [visible, setVisible] = useState({});
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [openNote, setOpenNote] = useState(null);
  const [annotations, setAnnotations] = useState({});
  const [flashId, setFlashId] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [toasts, setToasts] = useState([]);

  const [hptr, setHptr] = useState(0);
  const [histLen, setHistLen] = useState(1);
  const historyRef = useRef([initial]);
  const hptrRef = useRef(0);

  const taRef = useRef(null);
  const preRef = useRef(null);
  const gutterRef = useRef(null);
  const searchRef = useRef(null);
  const nodeRefs = useRef({});
  const dragRef = useRef(null);
  const noteDraftRef = useRef(null);
  const typingTimer = useRef(null);
  const skipParse = useRef(false);

  const toast = useCallback((msg, kind = "ok") => {
    const tid = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { tid, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.tid !== tid)), 2600);
  }, []);

  /* load persisted annotations + theme */
  useEffect(() => {
    try {
      const a = JSON.parse(localStorage.getItem(ANNO_KEY) || "{}");
      if (a && typeof a === "object") setAnnotations(a);
    } catch {}
    const t = localStorage.getItem(THEME_KEY);
    if (t === "light" || t === "dark") setTheme(t);
  }, []);
  useEffect(() => {
    localStorage.setItem(ANNO_KEY, JSON.stringify(annotations));
  }, [annotations]);
  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  /* parse text (debounced) into data */
  useEffect(() => {
    if (skipParse.current) {
      skipParse.current = false;
      return;
    }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      const res = parseJson(text);
      if (res.ok) {
        setData(res.value);
        setError(null);
      } else if (res.empty) {
        setData(undefined);
        setError(null);
      } else {
        setError(res.error);
      }
    }, 250);
    return () => clearTimeout(typingTimer.current);
  }, [text]);

  /* history — refs are the source of truth; state mirrors for rendering */
  const pushHistory = useCallback((t) => {
    const trimmed = historyRef.current.slice(0, hptrRef.current + 1);
    if (trimmed[trimmed.length - 1] === t) return;
    let next = [...trimmed, t];
    if (next.length > 100) next = next.slice(-100);
    historyRef.current = next;
    hptrRef.current = next.length - 1;
    setHptr(hptrRef.current);
    setHistLen(next.length);
  }, []);

  // coalesce typed edits into a single history entry once typing settles
  useEffect(() => {
    const tm = setTimeout(() => {
      if (text !== historyRef.current[hptrRef.current]) pushHistory(text);
    }, 600);
    return () => clearTimeout(tm);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyData = useCallback(
    (newData, label) => {
      const t = beautify(newData, indent);
      skipParse.current = true;
      setData(newData);
      setText(t);
      setError(null);
      pushHistory(t);
      if (label) toast(label);
    },
    [indent, pushHistory, toast]
  );

  const undo = useCallback(() => {
    if (hptrRef.current <= 0) return;
    hptrRef.current -= 1;
    skipParse.current = false;
    setHptr(hptrRef.current);
    setText(historyRef.current[hptrRef.current]);
  }, []);

  const redo = useCallback(() => {
    if (hptrRef.current >= historyRef.current.length - 1) return;
    hptrRef.current += 1;
    skipParse.current = false;
    setHptr(hptrRef.current);
    setText(historyRef.current[hptrRef.current]);
  }, []);

  /* toolbar actions */
  const reformat = useCallback(
    (fn, label) => {
      const res = parseJson(text);
      if (!res.ok) {
        toast(`Cannot ${label.toLowerCase()} — invalid JSON`, "err");
        return false;
      }
      const t = fn(res.value);
      skipParse.current = true;
      setData(res.value);
      setText(t);
      setError(null);
      pushHistory(t);
      toast(`${label} done`);
      return true;
    },
    [text, pushHistory, toast]
  );

  const doBeautify = useCallback(
    (ind = indent) => reformat((v) => beautify(v, ind), "Beautify"),
    [reformat, indent]
  );
  const doMinify = useCallback(() => reformat((v) => minify(v), "Minify"), [reformat]);

  const setIndentAndReformat = (ind) => {
    setIndent(ind);
    const res = parseJson(text);
    if (res.ok) {
      const t = beautify(res.value, ind);
      skipParse.current = true;
      setText(t);
      pushHistory(t);
    }
  };

  /* expand / collapse */
  const toggle = useCallback((nid) => {
    setExpanded((s) => {
      const n = new Set(s);
      n.has(nid) ? n.delete(nid) : n.add(nid);
      return n;
    });
  }, []);
  const expandAll = useCallback(() => {
    if (data === undefined) return;
    setExpanded(new Set(allContainerPaths(data)));
  }, [data]);
  const collapseAll = useCallback(() => setExpanded(new Set(["root"])), []);
  const showMore = useCallback((nid, total) => {
    setVisible((v) => ({ ...v, [nid]: Math.min(total, (v[nid] || PAGE) + PAGE) }));
  }, []);

  /* search */
  const search = useMemo(() => {
    if (data === undefined) return { matches: new Set(), ancestors: new Set(), count: 0, q: query };
    return { ...searchTree(data, query), q: query };
  }, [data, query]);

  const effectiveExpanded = useMemo(() => {
    if (!query) return expanded;
    const n = new Set(expanded);
    search.ancestors.forEach((a) => n.add(a));
    search.matches.forEach((m) => n.add(m));
    return n;
  }, [expanded, query, search]);

  /* tree editing */
  const startEdit = useCallback((id, kind) => setEditing({ id, kind }), []);
  const cancelEdit = useCallback(() => setEditing(null), []);

  const commitValue = useCallback(
    (path, raw) => {
      setEditing(null);
      applyData(setAtPath(data, path, coerceScalar(raw)));
    },
    [data, applyData]
  );
  const commitKey = useCallback(
    (path, newKey) => {
      setEditing(null);
      const nk = newKey.trim();
      if (!nk || nk === path[path.length - 1]) return;
      const next = renameKeyAtPath(data, path, nk);
      if (next === null) {
        toast("Key already exists", "err");
        return;
      }
      applyData(next);
    },
    [data, applyData, toast]
  );
  const remove = useCallback((path) => applyData(deleteAtPath(data, path)), [data, applyData]);
  const duplicate = useCallback((path) => applyData(duplicateAtPath(data, path)), [data, applyData]);
  const reorder = useCallback(
    (parentPath, from, to) => applyData(reorderChild(data, parentPath, from, to)),
    [data, applyData]
  );
  const addChildNode = useCallback(
    (parentPath, container) => {
      if (Array.isArray(container)) {
        applyData(addChild(data, parentPath, null, ""));
      } else {
        const key = window.prompt("New key name:");
        if (key === null) return;
        applyData(addChild(data, parentPath, key.trim() || "newKey", ""));
      }
      setExpanded((s) => new Set(s).add(pathId(parentPath)));
    },
    [data, applyData]
  );

  /* annotations */
  const toggleNote = useCallback((id) => setOpenNote((cur) => (cur === id ? null : id)), []);
  const saveNote = useCallback(
    (id, path) => {
      const note = (noteDraftRef.current?.value || "").trim();
      setAnnotations((a) => {
        const n = { ...a };
        if (!note) delete n[id];
        else n[id] = { note, path };
        return n;
      });
      setOpenNote(null);
      toast(note ? "Annotation saved" : "Annotation cleared");
    },
    [toast]
  );
  const deleteNote = useCallback(
    (id) => {
      setAnnotations((a) => {
        const n = { ...a };
        delete n[id];
        return n;
      });
      setOpenNote(null);
      toast("Annotation deleted");
    },
    [toast]
  );

  /* navigation to a node (sidebar / search jump) */
  const registerRef = useCallback((id, el) => {
    if (el) nodeRefs.current[id] = el;
    else delete nodeRefs.current[id];
  }, []);

  const navigate = useCallback((path) => {
    setView("tree");
    setExpanded((s) => {
      const n = new Set(s);
      for (let i = 0; i <= path.length; i++) n.add(pathId(path.slice(0, i)));
      return n;
    });
    const id = pathId(path);
    requestAnimationFrame(() => {
      const el = nodeRefs.current[id];
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
      setFlashId(id);
      setTimeout(() => setFlashId(null), 1500);
    });
  }, []);

  /* editor scroll sync + gutter */
  const onEditorScroll = () => {
    if (preRef.current && taRef.current) {
      preRef.current.scrollTop = taRef.current.scrollTop;
      preRef.current.scrollLeft = taRef.current.scrollLeft;
    }
    if (gutterRef.current && taRef.current) gutterRef.current.scrollTop = taRef.current.scrollTop;
  };
  const lineCount = useMemo(() => text.split("\n").length, [text]);
  const highlighted = useMemo(() => (text.length > HL_LIMIT ? null : highlightJson(text)), [text]);

  /* export / clipboard */
  const copy = async (str, label) => {
    try {
      await navigator.clipboard.writeText(str);
      toast(label || "Copied");
    } catch {
      toast("Clipboard blocked", "err");
    }
  };
  const download = (str, name, mime = "application/json") => {
    const blob = new Blob([str], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const downloadBeautified = () => {
    const res = parseJson(text);
    download(res.ok ? beautify(res.value, indent) : text, "data.json");
    toast("Downloaded JSON");
  };
  const exportAnnotations = () => {
    const out = Object.entries(annotations).map(([id, v]) => ({
      path: displayPath(v.path),
      pathId: id,
      note: v.note,
    }));
    download(JSON.stringify(out, null, 2), "annotations.json");
    toast("Exported annotations");
  };
  const exportHtml = () => {
    const res = parseJson(text);
    if (!res.ok) {
      toast("Fix JSON before HTML export", "err");
      return;
    }
    const noteMap = {};
    for (const [id, v] of Object.entries(annotations)) noteMap[id] = v.note;
    download(buildHtmlExport(res.value, noteMap), "json-view.html", "text/html");
    toast("Exported HTML view");
  };

  const loadFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      skipParse.current = false;
      setText(String(r.result));
    };
    r.readAsText(f);
    e.target.value = "";
  };

  /* keyboard shortcuts */
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "b") {
        e.preventDefault();
        doBeautify();
      } else if (k === "m") {
        e.preventDefault();
        doMinify();
      } else if (k === "f") {
        e.preventDefault();
        setView("tree");
        setTimeout(() => searchRef.current?.focus(), 30);
      } else if (k === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (k === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doBeautify, doMinify, undo, redo]);

  const annoEntries = Object.entries(annotations);

  const ctx = {
    expanded: effectiveExpanded,
    toggle,
    visible,
    showMore,
    search,
    annotations,
    editing,
    startEdit,
    cancelEdit,
    commitValue,
    commitKey,
    remove,
    duplicate,
    reorder,
    addChild: addChildNode,
    toggleNote,
    saveNote,
    deleteNote,
    openNote,
    noteDraftRef,
    registerRef,
    flashId,
    dragRef,
    dragOver,
    setDragOver,
  };

  return (
    <div className={`jstudio ${theme === "light" ? "light" : ""}`}>
      <div className="js-head">
        <div>
          <h1>JSON Converter &amp; Beautifier</h1>
          <p>Beautify, minify, validate, explore as a tree, and annotate large JSON documents.</p>
        </div>
        <span className={`js-status ${error ? "err" : data !== undefined ? "ok" : ""}`}>
          <span className="dot" />
          {error
            ? `Invalid${error.line ? ` · line ${error.line}, col ${error.column}` : ""}`
            : data !== undefined
            ? "Valid JSON"
            : "Empty"}
        </span>
      </div>

      <div className="js-toolbar">
        <button className="js-btn primary" onClick={() => doBeautify()}>
          ✨ Beautify <span className="kbd">⌘B</span>
        </button>
        <button className="js-btn" onClick={doMinify}>
          ▬ Minify <span className="kbd">⌘M</span>
        </button>
        <div className="js-seg" title="Indentation">
          <button className={indent === 2 ? "active" : ""} onClick={() => setIndentAndReformat(2)}>
            2 sp
          </button>
          <button className={indent === 4 ? "active" : ""} onClick={() => setIndentAndReformat(4)}>
            4 sp
          </button>
        </div>
        <div className="js-sep" />
        <button className="js-btn" onClick={undo} disabled={hptr <= 0}>
          ↶ Undo
        </button>
        <button className="js-btn" onClick={redo} disabled={hptr >= histLen - 1}>
          ↷ Redo
        </button>
        <div className="js-sep" />
        <div className="js-seg">
          <button className={view === "code" ? "active" : ""} onClick={() => setView("code")}>
            ⌨ Editor
          </button>
          <button className={view === "tree" ? "active" : ""} onClick={() => setView("tree")}>
            🌳 Tree
          </button>
        </div>

        <div className="js-spacer" />

        <label className="js-btn" style={{ cursor: "pointer" }}>
          📂 Open
          <input type="file" accept=".json,application/json,text/plain" hidden onChange={loadFile} />
        </label>
        <button className="js-btn" onClick={() => copy(text, "JSON copied")}>
          ⧉ Copy
        </button>
        <button className="js-btn" onClick={downloadBeautified}>
          ⬇ JSON
        </button>
        <button className="js-btn" onClick={exportAnnotations} disabled={!annoEntries.length}>
          ⬇ Notes
        </button>
        <button className="js-btn" onClick={exportHtml}>
          ⬇ HTML
        </button>
        <button className="js-btn" onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}>
          {theme === "dark" ? "☀ Light" : "🌙 Dark"}
        </button>
      </div>

      <div className="js-main">
        <div className="js-pane">
          {view === "code" ? (
            <>
              <div className="js-editor">
                <div className="js-gutter" ref={gutterRef}>
                  {Array.from({ length: lineCount }, (_, i) => (
                    <div key={i} className={error && error.line === i + 1 ? "errline" : ""}>
                      {i + 1}
                    </div>
                  ))}
                </div>
                <div className="js-code-wrap">
                  {highlighted !== null && (
                    <pre ref={preRef} aria-hidden="true" dangerouslySetInnerHTML={{ __html: highlighted + "\n" }} />
                  )}
                  <textarea
                    ref={taRef}
                    value={text}
                    spellCheck={false}
                    onChange={(e) => {
                      skipParse.current = false;
                      setText(e.target.value);
                    }}
                    onScroll={onEditorScroll}
                    placeholder="Paste or type JSON here…"
                    style={highlighted === null ? { color: "var(--js-text)" } : undefined}
                  />
                </div>
              </div>
              {error && (
                <p className="js-error">
                  ✕ {error.message}
                  {error.line ? ` (line ${error.line}, column ${error.column})` : ""}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="js-tree-search">
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search keys & values…  (⌘F)"
                />
                <span className="hits">{query ? `${search.count} match` : ""}</span>
                <button className="js-btn" onClick={expandAll} title="Expand all">
                  ⊞
                </button>
                <button className="js-btn" onClick={collapseAll} title="Collapse all">
                  ⊟
                </button>
              </div>
              <div className="js-tree">
                {data === undefined ? (
                  <p className="js-empty">{error ? "Fix the JSON to view the tree." : "No data."}</p>
                ) : isContainer(data) ? (
                  <Children value={data} path={[]} depth={0} ctx={ctx} />
                ) : (
                  <TreeNode value={data} path={[]} depth={0} ctx={ctx} />
                )}
              </div>
            </>
          )}
        </div>

        <aside className="js-sidebar">
          <h3>
            Annotations <span className="count">{annoEntries.length}</span>
          </h3>
          <div className="js-anno-list">
            {!annoEntries.length ? (
              <p className="js-empty">
                Click 💬 beside any node in the tree to attach a note. Notes persist locally and never touch
                the JSON itself.
              </p>
            ) : (
              annoEntries.map(([id, v]) => (
                <div className="js-anno" key={id}>
                  <div className="path" onClick={() => navigate(v.path)} title="Jump to node">
                    {displayPath(v.path)}
                  </div>
                  <div className="note">{v.note}</div>
                  <div className="anno-actions">
                    <button
                      className="js-btn"
                      onClick={() => {
                        navigate(v.path);
                        setTimeout(() => setOpenNote(id), 250);
                      }}
                    >
                      Edit
                    </button>
                    <button className="js-btn danger" onClick={() => deleteNote(id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <div className="js-toast-stack">
        {toasts.map((t) => (
          <div key={t.tid} className={`js-toast ${t.kind === "err" ? "err" : ""}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
