/*
 * Helpers to turn arbitrary JSON into a flat table (rows of objects) suitable
 * for CSV / Excel export. Nested objects are flattened with dotted keys; arrays
 * are JSON-stringified into a single cell.
 */

export function flatten(obj, prefix = "", out = {}) {
  if (obj === null || obj === undefined) {
    if (prefix) out[prefix] = "";
    return out;
  }
  if (Array.isArray(obj)) {
    out[prefix] = JSON.stringify(obj);
    return out;
  }
  if (typeof obj === "object") {
    const keys = Object.keys(obj);
    if (!keys.length && prefix) {
      out[prefix] = "";
      return out;
    }
    for (const k of keys) {
      const next = prefix ? `${prefix}.${k}` : k;
      flatten(obj[k], next, out);
    }
    return out;
  }
  out[prefix] = obj;
  return out;
}

/**
 * Normalize parsed JSON into:
 *   { rows: Array<Object>, columns: string[] }
 * Accepts an array of records, a single object, or an object whose first
 * array-valued property holds the records.
 */
export function toTable(data) {
  let records;

  if (Array.isArray(data)) {
    records = data;
  } else if (data && typeof data === "object") {
    const arrayProp = Object.values(data).find((v) => Array.isArray(v));
    records = arrayProp || [data];
  } else {
    records = [{ value: data }];
  }

  const rows = records.map((rec) => {
    if (rec === null || typeof rec !== "object" || Array.isArray(rec)) {
      return flatten(rec, "value");
    }
    return flatten(rec);
  });

  const columns = [];
  const seen = new Set();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }

  return { rows, columns };
}

function escapeCSV(value) {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function toCSV({ rows, columns }) {
  const header = columns.map(escapeCSV).join(",");
  const body = rows
    .map((row) => columns.map((col) => escapeCSV(row[col])).join(","))
    .join("\r\n");
  return body ? `${header}\r\n${body}` : header;
}
