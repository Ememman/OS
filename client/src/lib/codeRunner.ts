import { evaluateMathExpression } from "./mathParser";

export type SupportedLanguage = "web" | "javascript" | "typescript" | "python" | "sql" | "markdown";

export interface LogEntry {
  type: "log" | "warn" | "error" | "info";
  args: string[];
  time: string;
}

export interface SqlResult {
  columns: string[];
  rows: Record<string, any>[];
  message: string;
  rowCount: number;
}

export function buildWebPreviewDoc(html: string, css: string, js: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 12px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #e2e8f0;
      background: #0f111a;
      min-height: 100%;
      overflow-x: hidden;
    }
    @media (max-width: 480px) {
      body { padding: 8px; }
      .card { max-width: 100% !important; padding: 20px 14px !important; }
      .btn-group { flex-wrap: wrap !important; gap: 6px !important; }
      button { padding: 8px 12px !important; font-size: 11px !important; }
    }
    ${css}
  </style>
</head>
<body>
  ${html}
  <script>
    (function() {
      const send = (type, args) => {
        try {
          window.parent.postMessage({
            type: 'CODEPLAY_CONSOLE',
            logType: type,
            args: args.map(a => {
              if (typeof a === 'object') {
                try { return JSON.stringify(a, null, 2); } catch { return String(a); }
              }
              return String(a);
            })
          }, '*');
        } catch (_) {}
      };

      const _log = console.log;
      const _warn = console.warn;
      const _error = console.error;

      console.log = function(...args) { _log.apply(console, args); send('log', args); };
      console.warn = function(...args) { _warn.apply(console, args); send('warn', args); };
      console.error = function(...args) { _error.apply(console, args); send('error', args); };

      window.onerror = function(msg, url, line) {
        send('error', ['[Runtime Error] ' + msg + ' (Line ' + line + ')']);
      };
    })();

    try {
      ${js}
    } catch (err) {
      console.error(err.message || String(err));
    }
  </script>
</body>
</html>`;
}

export function stripTypeScriptTypes(tsCode: string): string {
  let js = tsCode;
  js = js.replace(/export\s+interface\s+\w+[\s\S]*?\{[\s\S]*?\}/g, "");
  js = js.replace(/interface\s+\w+[\s\S]*?\{[\s\S]*?\}/g, "");
  js = js.replace(/export\s+type\s+\w+[\s\S]*?;/g, "");
  js = js.replace(/type\s+\w+[\s\S]*?;/g, "");
  js = js.replace(/\s+as\s+[A-Za-z0-9_<>[\]]+/g, "");
  js = js.replace(/:\s*([A-Za-z0-9_<>[\]]+|\{[^}]*\})\s*(=|;|,|\))/g, "$2");
  js = js.replace(/\):\s*[A-Za-z0-9_<>[\]]+\s*\{/g, ") {");
  return js;
}

export async function executeJavaScript(
  code: string,
  isTypeScript = false
): Promise<{ logs: LogEntry[]; durationMs: number; error?: string }> {
  const logs: LogEntry[] = [];
  const getTime = () => new Date().toLocaleTimeString([], { hour12: false });
  const processedCode = isTypeScript ? stripTypeScriptTypes(code) : code;
  const startTime = performance.now();

  const runId = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const safeCode = processedCode.replace(/<\/script>/gi, "<\\/script>");
  const runnerHtml = `<!DOCTYPE html><html><head><meta charset="UTF-8" /></head><body><script>
    (function() {
      const runId = ${JSON.stringify(runId)};
      const fmt = (a) => {
        if (typeof a === 'object' && a !== null) {
          try { return JSON.stringify(a, null, 2); } catch { return String(a); }
        }
        return String(a);
      };
      const send = (msg) => {
        try { window.parent.postMessage(Object.assign({ runId }, msg), '*'); } catch (_) {}
      };
      console.log = (...args) => send({ type: 'CODEPLAY_JS_LOG', logType: 'log', args: args.map(fmt) });
      console.warn = (...args) => send({ type: 'CODEPLAY_JS_LOG', logType: 'warn', args: args.map(fmt) });
      console.error = (...args) => send({ type: 'CODEPLAY_JS_LOG', logType: 'error', args: args.map(fmt) });
      console.info = (...args) => send({ type: 'CODEPLAY_JS_LOG', logType: 'info', args: args.map(fmt) });
      window.onerror = (msg) => send({ type: 'CODEPLAY_JS_ERROR', error: String(msg) });
      window.onunhandledrejection = (ev) => send({ type: 'CODEPLAY_JS_ERROR', error: String(ev && ev.reason || 'Unhandled rejection') });

      (async () => {
        try {
          "use strict";
          ${safeCode}
          send({ type: 'CODEPLAY_JS_DONE' });
        } catch (err) {
          send({ type: 'CODEPLAY_JS_ERROR', error: (err && err.message) ? err.message : String(err) });
          send({ type: 'CODEPLAY_JS_DONE' });
        }
      })();
    })();
  </script></body></html>`;

  const errorMsg = await new Promise<string | undefined>((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.display = "none";

    let settled = false;
    let firstError: string | undefined;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    const finish = (err?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(err ?? firstError);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || data.runId !== runId) return;

      if (data.type === "CODEPLAY_JS_LOG" && Array.isArray(data.args)) {
        const logType: LogEntry["type"] =
          data.logType === "warn" || data.logType === "error" || data.logType === "info"
            ? data.logType
            : "log";
        logs.push({ type: logType, args: data.args.map(String), time: getTime() });
      } else if (data.type === "CODEPLAY_JS_ERROR") {
        const msg = String(data.error || "Runtime error");
        if (!firstError) firstError = msg;
        logs.push({ type: "error", args: [`Runtime Error: ${msg}`], time: getTime() });
      } else if (data.type === "CODEPLAY_JS_DONE") {
        finish();
      }
    };

    const timer = window.setTimeout(() => {
      const msg = "Execution timed out after 5s";
      logs.push({ type: "error", args: [`Runtime Error: ${msg}`], time: getTime() });
      finish(msg);
    }, 5000);

    window.addEventListener("message", onMessage);
    iframe.srcdoc = runnerHtml;
    document.body.appendChild(iframe);
  });

  const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
  return { logs, durationMs, error: errorMsg };
}

let pyodideInstance: any = null;
let pyodideLoadingPromise: Promise<any> | null = null;

async function getPyodide(): Promise<any> {
  if (pyodideInstance) return pyodideInstance;
  if ((window as any).loadPyodide) {
    pyodideInstance = await (window as any).loadPyodide();
    return pyodideInstance;
  }
  if (!pyodideLoadingPromise) {
    pyodideLoadingPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
      script.onload = async () => {
        try {
          pyodideInstance = await (window as any).loadPyodide();
          resolve(pyodideInstance);
        } catch (e) {
          reject(e);
        }
      };
      script.onerror = () => reject(new Error("Network offline: Using fallback Python interpreter"));
      document.head.appendChild(script);
    });
  }
  return pyodideLoadingPromise;
}

export async function executePython(
  code: string
): Promise<{ logs: LogEntry[]; durationMs: number; error?: string }> {
  const logs: LogEntry[] = [];
  const getTime = () => new Date().toLocaleTimeString([], { hour12: false });
  const startTime = performance.now();

  try {
    const py = await getPyodide();
    py.setStdout({
      batched: (str: string) => {
        logs.push({ type: "log", args: [str], time: getTime() });
      },
    });
    py.setStderr({
      batched: (str: string) => {
        logs.push({ type: "error", args: [str], time: getTime() });
      },
    });
    const res = await py.runPythonAsync(code);
    if (res !== undefined && res !== null && typeof res !== "function") {
      logs.push({ type: "info", args: [`=> ${String(res)}`], time: getTime() });
    }
  } catch (err: any) {
    try {
      executePythonFallback(code, logs, getTime);
    } catch (fallbackErr: any) {
      logs.push({
        type: "error",
        args: [`[Python Error] ${err.message || fallbackErr.message || String(err)}`],
        time: getTime(),
      });
      return { logs, durationMs: Math.round(performance.now() - startTime), error: String(err) };
    }
  }

  const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
  return { logs, durationMs };
}

function evalPythonFallbackExpr(expr: string, scope: Record<string, unknown>): unknown {
  const trimmed = expr.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  if (trimmed === "True") return true;
  if (trimmed === "False") return false;
  if (trimmed === "None") return null;
  if (Object.prototype.hasOwnProperty.call(scope, trimmed)) {
    return scope[trimmed];
  }
  const numericScope: Record<string, number> = {};
  for (const [k, v] of Object.entries(scope)) {
    if (typeof v === "number" && Number.isFinite(v)) numericScope[k] = v;
  }
  try {
    return evaluateMathExpression(trimmed, numericScope);
  } catch {
    return trimmed.replace(/^['"]|['"]$/g, "");
  }
}

function executePythonFallback(code: string, logs: LogEntry[], getTime: () => string) {
  const lines = code.split("\n");
  const scope: Record<string, unknown> = Object.create(null);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const printMatch = line.match(/^print\((.*)\)$/);
    if (printMatch) {
      const expr = printMatch[1];
      const val = String(evalPythonFallbackExpr(expr, scope));
      logs.push({ type: "log", args: [val], time: getTime() });
      continue;
    }

    const assignMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch) {
      const varName = assignMatch[1];
      const expr = assignMatch[2];
      scope[varName] = evalPythonFallbackExpr(expr, scope);
    }
  }
}

export function executeSql(script: string): {
  result?: SqlResult;
  logs: LogEntry[];
  durationMs: number;
  error?: string;
} {
  const startTime = performance.now();
  const logs: LogEntry[] = [];
  const getTime = () => new Date().toLocaleTimeString([], { hour12: false });

  const tables: Record<string, { cols: string[]; rows: Record<string, any>[] }> = {};
  const statements = script
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);

  let lastSelect: SqlResult | undefined;

  try {
    for (const stmt of statements) {
      if (/^CREATE\s+TABLE/i.test(stmt)) {
        const match = stmt.match(/CREATE\s+TABLE\s+([a-zA-Z0-9_]+)\s*\(([\s\S]*?)\)/i);
        if (match) {
          const tableName = match[1];
          const cols = match[2].split(",").map((c) => c.trim().split(/\s+/)[0]);
          tables[tableName] = { cols, rows: [] };
          logs.push({
            type: "info",
            args: [`✓ Created table "${tableName}" with columns [${cols.join(", ")}]`],
            time: getTime(),
          });
        }
      }
      else if (/^INSERT\s+INTO/i.test(stmt)) {
        const match = stmt.match(
          /INSERT\s+INTO\s+([a-zA-Z0-9_]+)(?:\s*\(([\s\S]*?)\))?\s+VALUES\s*\(([\s\S]*?)\)/i
        );
        if (match) {
          const tableName = match[1];
          if (!tables[tableName]) {
            throw new Error(`Table "${tableName}" does not exist`);
          }
          const rawVals = match[3]
            .split(",")
            .map((v) => v.trim().replace(/^['"`]|['"`]$/g, ""));
          const row: Record<string, any> = {};
          tables[tableName].cols.forEach((col, idx) => {
            const raw = rawVals[idx] ?? "";
            row[col] = !isNaN(Number(raw)) && raw !== "" ? Number(raw) : raw;
          });
          tables[tableName].rows.push(row);
          logs.push({
            type: "log",
            args: [`✓ Inserted 1 row into "${tableName}"`],
            time: getTime(),
          });
        }
      }
      else if (/^SELECT/i.test(stmt)) {
        const match = stmt.match(
          /SELECT\s+([\s\S]*?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+([\s\S]*?))?(?:\s+ORDER\s+BY\s+([a-zA-Z0-9_]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i
        );
        if (match) {
          const selColsStr = match[1].trim();
          const tableName = match[2].trim();
          const whereClause = match[3]?.trim();
          const orderCol = match[4]?.trim();
          const orderDir = (match[5] || "ASC").toUpperCase();
          const limitNum = match[6] ? parseInt(match[6], 10) : undefined;

          if (!tables[tableName]) {
            throw new Error(`Table "${tableName}" does not exist`);
          }

          let rows = [...tables[tableName].rows];

          if (whereClause) {
            const wMatch = whereClause.match(/([a-zA-Z0-9_]+)\s*(=|!=|>|<|>=|<=)\s*(.+)/);
            if (wMatch) {
              const [, col, op, valRaw] = wMatch;
              const val = valRaw.trim().replace(/^['"`]|['"`]$/g, "");
              const numVal = Number(val);
              rows = rows.filter((r) => {
                const rVal = r[col];
                if (!isNaN(numVal) && typeof rVal === "number") {
                  if (op === "=") return rVal === numVal;
                  if (op === "!=") return rVal !== numVal;
                  if (op === ">") return rVal > numVal;
                  if (op === "<") return rVal < numVal;
                  if (op === ">=") return rVal >= numVal;
                  if (op === "<=") return rVal <= numVal;
                }
                return op === "=" ? String(rVal) === val : String(rVal) !== val;
              });
            }
          }

          if (orderCol) {
            rows.sort((a, b) => {
              const valA = a[orderCol];
              const valB = b[orderCol];
              if (valA < valB) return orderDir === "DESC" ? 1 : -1;
              if (valA > valB) return orderDir === "DESC" ? -1 : 1;
              return 0;
            });
          }

          if (limitNum) {
            rows = rows.slice(0, limitNum);
          }

          const cols =
            selColsStr === "*"
              ? tables[tableName].cols
              : selColsStr.split(",").map((c) => c.trim());

          lastSelect = {
            columns: cols,
            rows,
            message: `Selected ${rows.length} rows from "${tableName}"`,
            rowCount: rows.length,
          };

          logs.push({
            type: "info",
            args: [`✓ Query OK: ${rows.length} rows returned`],
            time: getTime(),
          });
        }
      }
    }
  } catch (err: any) {
    logs.push({
      type: "error",
      args: [`[SQL Error] ${err.message || String(err)}`],
      time: getTime(),
    });
    return {
      logs,
      durationMs: Math.round(performance.now() - startTime),
      error: err.message,
    };
  }

  const durationMs = Math.round((performance.now() - startTime) * 100) / 100;
  return { result: lastSelect, logs, durationMs };
}

export function renderMarkdownToHtml(md: string): string {
  let html = md
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  html = html.replace(/```([a-z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    return `<div class="code-block my-3 rounded-lg overflow-hidden border border-white/10 bg-black/40"><div class="px-3 py-1 bg-white/5 border-b border-white/5 text-[10px] font-mono text-white/50">${lang || "code"}</div><pre class="p-3 text-xs font-mono text-emerald-300 overflow-x-auto whitespace-pre"><code>${code}</code></pre></div>`;
  });

  html = html.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-white/10 text-emerald-300 font-mono text-xs">$1</code>');

  html = html.replace(/^#### (.*$)/gim, '<h4 class="text-xs font-semibold text-white/90 mt-3 mb-1.5">$1</h4>');
  html = html.replace(/^### (.*$)/gim, '<h3 class="text-sm font-semibold text-white mt-4 mb-2">$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2 class="text-base font-bold text-white mt-4 mb-2 pb-1 border-b border-white/10">$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1 class="text-lg font-bold text-white mt-5 mb-2.5 pb-1.5 border-b border-white/15">$1</h1>');

  html = html.replace(/^> (.*$)/gim, '<blockquote class="border-l-2 border-accent pl-3 my-2 text-white/70 italic text-xs">$1</blockquote>');

  html = html.replace(/^---$/gim, '<hr class="border-white/10 my-3" />');

  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-white">$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em class="italic text-white/80">$1</em>');
  html = html.replace(/~~([^~]+)~~/g, '<del class="line-through text-white/40">$1</del>');

  html = html.replace(/^\s*[-*]\s+(.*$)/gim, '<li class="ml-4 list-disc text-white/80 text-xs my-0.5">$1</li>');

  html = html.replace(/^\s*\d+\.\s+(.*$)/gim, '<li class="ml-4 list-decimal text-white/80 text-xs my-0.5">$1</li>');

  const lines = html.split("\n");
  const parsedLines: string[] = [];
  let inTable = false;
  let tableRows: string[] = [];

  const flushTable = () => {
    if (tableRows.length > 0) {
      let tHtml = '<div class="overflow-x-auto my-3"><table class="w-full text-xs text-left border-collapse border border-white/10 rounded-lg overflow-hidden">';
      tableRows.forEach((r, idx) => {
        if (/^\|?(\s*:?-+:?\s*\|)+\s*$/.test(r)) return;
        const cells = r.split("|").slice(1, -1).map((c) => c.trim());
        if (cells.length === 0) return;
        if (idx === 0) {
          tHtml += '<thead class="bg-white/5 border-b border-white/10 text-white/90"><tr>' +
            cells.map((c) => `<th class="px-3 py-2 font-medium">${c}</th>`).join("") +
            "</tr></thead><tbody>";
        } else {
          tHtml += '<tr class="border-b border-white/5 hover:bg-white/[0.02]">' +
            cells.map((c) => `<td class="px-3 py-1.5 text-white/70">${c}</td>`).join("") +
            "</tr>";
        }
      });
      tHtml += "</tbody></table></div>";
      parsedLines.push(tHtml);
      tableRows = [];
    }
  };

  for (const line of lines) {
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      inTable = true;
      tableRows.push(line.trim());
    } else {
      if (inTable) {
        flushTable();
        inTable = false;
      }
      if (
        line.trim().length > 0 &&
        !line.startsWith("<h") &&
        !line.startsWith("<blockquote") &&
        !line.startsWith("<li") &&
        !line.startsWith("<div") &&
        !line.startsWith("<hr") &&
        !line.startsWith("<table")
      ) {
        parsedLines.push(`<p class="my-1 text-xs text-white/80 leading-relaxed">${line}</p>`);
      } else {
        parsedLines.push(line);
      }
    }
  }
  if (inTable) {
    flushTable();
  }

  return parsedLines.join("\n");
}
