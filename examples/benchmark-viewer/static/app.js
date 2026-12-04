/* ---------------------------------------------------------------------------
 * app.js — request explorer + comparison dashboard for the benchmark logs.
 * Fetches /api/bundle (parsed JSON from bench_data.py) and renders:
 *   - KPI strip
 *   - per-run charts (latency / throughput / tokens / cache reuse)
 *   - request table + detail card (click / arrow keys to explore)
 *   - GPU memory, util/power/temp, VRAM bandwidth, MTP acceptance, tokens
 *   - a side-by-side compare view
 * No framework, no CDN: just SVG/HTML from charts.js.
 * --------------------------------------------------------------------------- */

const C = window.Charts;

const COLORS = {
  sky: "#38bdf8", green: "#34d399", amber: "#fbbf24", rose: "#fb7185",
  violet: "#a78bfa", dim: "#475569", slate: "#94a3b8", white: "#e6edf3",
};

const state = {
  bundle: null,
  view: null,          // run id or "compare"
  selIndex: 0,         // selected request index within the current run
};

let chartHandles = [];
let selectionCharts = [];
let detailEl = null;   // the detail-card body element (module scope, set per render)

function destroyCharts() {
  for (const h of chartHandles) h.destroy();
  chartHandles = [];
  selectionCharts = [];
}
function reg(inst, isSelectionChart = false) { chartHandles.push(inst); if (isSelectionChart) selectionCharts.push(inst); return inst; }

function dom(tag, cls, htmlStr, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (htmlStr !== undefined) node.innerHTML = htmlStr;
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function phaseKey(phase) {
  if (phase.startsWith("Opening")) return "Opening";
  return phase;
}
function phaseShort(phase) {
  if (phase.startsWith("Opening")) return "Open/Inv";
  return phase;
}
function phaseChip(phase) {
  return dom("span", "chip chip-phase p-" + phaseKey(phase), phaseShort(phase));
}
function finishChip(finish) {
  return dom("span", "chip chip-finish finish-" + finish, finish);
}

function fmtTokens(v) { return C.fmtK(v); }
function fmtTps(v) { return v == null ? "—" : C.fmtK(v) + " tok/s"; }
function fmtSec2(v) { return v == null ? "—" : (v < 10 ? v.toFixed(2) : v.toFixed(1)) + "s"; }

function currentRun() {
  if (state.view === "compare" || !state.bundle) return null;
  return state.bundle.runs.find(r => r.id === state.view) || state.bundle.runs[0];
}

function selectedRequest() {
  const run = currentRun();
  if (!run || !run.requests.length) return null;
  state.selIndex = Math.max(0, Math.min(state.selIndex, run.requests.length - 1));
  return run.requests[state.selIndex];
}

/* -------------------------------------------------------------- KPIs --- */

function kpiCard(label, value, sub, tone) {
  const card = dom("div", "kpi" + (tone ? " " + tone : ""));
  card.appendChild(dom("div", "label", label));
  card.appendChild(dom("div", "value", value));
  if (sub) card.appendChild(dom("div", "sub", sub));
  return card;
}

function renderKpis() {
  const box = document.getElementById("kpis");
  box.innerHTML = "";
  if (state.view === "compare") {
    const runs = state.bundle.runs;
    const t = {
      n: runs.reduce((a, r) => a + r.summary.n_requests, 0),
      prompt: runs.reduce((a, r) => a + r.summary.total_prompt, 0),
      out: runs.reduce((a, r) => a + r.summary.total_out, 0),
      fresh: runs.reduce((a, r) => a + r.summary.total_fresh, 0),
      decodeS: runs.reduce((a, r) => a + r.summary.total_decode_s, 0),
      cached: runs.reduce((a, r) => a + r.summary.total_cached, 0),
      prefillS: runs.reduce((a, r) => a + r.summary.total_prefill_s, 0),
    };
    const cacheHit = 100 * t.cached / t.prompt;
    box.appendChild(kpiCard("Runs", String(runs.length), runs.map(r => r.name).join(" · ")));
    box.appendChild(kpiCard("Requests", String(t.n), "pooled"));
    box.appendChild(kpiCard("Cache hit", cacheHit.toFixed(1) + "%", `${C.fmtK(t.cached)} tokens cached`, "success"));
    box.appendChild(kpiCard("Output tokens", C.fmtK(t.out), "pooled"));
    box.appendChild(kpiCard("Decode (pooled)", C.fmtK(t.out / t.decodeS) + " tok/s", "weighted across runs", "violet"));
    box.appendChild(kpiCard("Prefill (pooled)", C.fmtK(t.fresh / t.prefillS) + " tok/s", "weighted across runs", "accent"));
    box.appendChild(kpiCard("Prompt tokens", C.fmtK(t.prompt), "pooled"));
    box.appendChild(kpiCard("Fresh tokens", C.fmtK(t.fresh), "uncached fresh prompt"));
    return;
  }
  const run = currentRun();
  const s = run.summary;
  const r = run.requests;
  const minT = Math.min(...r.map(x => x.ttft));
  const maxT = Math.max(...r.map(x => x.ttft));
  const reasoningPct = s.total_out ? (100 * s.total_reasoning / s.total_out).toFixed(0) : "0";
  box.appendChild(kpiCard("Requests", String(s.n_requests), `${C.fmtK(s.total_messages)} messages · tools: ${s.tools.join(", ")}`));
  box.appendChild(kpiCard("Prompt tokens", C.fmtK(s.total_prompt), `fresh ${C.fmtK(s.total_fresh)} · cached ${C.fmtK(s.total_cached)}`, "accent"));
  box.appendChild(kpiCard("Cache hit", s.cache_hit_pct.toFixed(1) + "%", `${C.fmtK(s.total_cached)} of ${C.fmtK(s.total_prompt)} cached`, "success"));
  box.appendChild(kpiCard("Output tokens", C.fmtK(s.total_out), `reasoning ${C.fmtK(s.total_reasoning)} (${reasoningPct}%)`, "violet"));
  box.appendChild(kpiCard("Prefill", C.fmtK(s.avg_prefill_tps) + " tok/s", `weighted · ${C.fmtSec(s.total_prefill_s)} total`, "accent"));
  box.appendChild(kpiCard("Decode", C.fmtK(s.avg_decode_tps) + " tok/s", `weighted · ${C.fmtSec(s.total_decode_s)} total`, "success"));
  box.appendChild(kpiCard("Avg TTFT", s.avg_ttft.toFixed(2) + "s", `fastest ${minT.toFixed(2)}s · slowest ${maxT.toFixed(2)}s`));
  box.appendChild(kpiCard("MTP acceptance", s.acceptance_pct === null ? "—" : s.acceptance_pct.toFixed(1) + "%",
    s.mtp_drafted_total ? `${C.fmtK(s.mtp_accepted_total)} accepted / ${C.fmtK(s.mtp_drafted_total)} drafted` : "n/a", "warn"));
}

/* --------------------------------------------------- dashboard chrome --- */

function chartCard(title, hint) {
  const card = dom("div", "card");
  const h2 = dom("h2", null);
  h2.appendChild(document.createTextNode(title));
  if (hint) h2.appendChild(dom("span", "hint", hint));
  card.appendChild(h2);
  const body = dom("div");
  card.appendChild(body);
  return { card, body };
}

/* ------------------------------------------------------------- table --- */

function renderTable(run) {
  const table = dom("table", "reqs");
  table.innerHTML = `<thead><tr><th>#</th><th>Phase</th><th>Prompt</th><th>Fresh</th><th>Out</th><th>Wall</th><th>TTFT</th><th>Decode</th></tr></thead>`;
  const body = dom("tbody");
  run.requests.forEach((r, i) => {
    const tr = dom("tr");
    if (i === state.selIndex) tr.className = "sel";
    tr.dataset.idx = i;
    tr.innerHTML = `
      <td>${r.n}</td>
      <td><span class="chip chip-phase p-${phaseKey(r.phase)}">${phaseShort(r.phase)}</span></td>
      <td title="cached ${C.fmtK(r.cached)}">${C.fmtK(r.prompt)}</td>
      <td>${C.fmtK(r.fresh)}</td>
      <td>${C.fmtK(r.out)}</td>
      <td>${r.wall_s.toFixed(1)}s</td>
      <td>${r.ttft.toFixed(2)}s</td>
      <td>${C.fmtK(r.decode_tps)}</td>`;
    body.appendChild(tr);
  });
  table.appendChild(body);
  return table;
}

/* ------------------------------------------------------------ detail --- */

function renderDetail(run) {
  if (!detailEl) return;
  const req = selectedRequest();
  if (!req) { detailEl.innerHTML = `<div class="empty">No requests.</div>`; return; }

  detailEl.innerHTML = "";

  const head = dom("div");
  head.style.display = "flex"; head.style.alignItems = "center";
  head.style.gap = "8px"; head.style.flexWrap = "wrap";
  head.appendChild(dom("div", "mono", `<strong style="font-size:18px">#${req.n}</strong>`));
  head.appendChild(phaseChip(req.phase));
  head.appendChild(finishChip(req.finish));
  for (const t of req.tool_names || []) head.appendChild(dom("span", "chip chip-tool", t));
  detailEl.appendChild(head);

  const grid = dom("div", "det-grid");
  const items = [
    ["Elapsed", `${C.fmtTimeShort(req.t_s)}`, `request #${req.n} of ${run.requests.length}`],
    ["Prompt", `${C.fmtK(req.prompt)} <small>tok</small>`, `${Math.round(req.cache_hit_pct)}% cached`],
    ["Fresh", `${C.fmtK(req.fresh)} <small>tok</small>`, req.cached ? `cache reused ${C.fmtK(req.cached)}` : "no prompt-cache hit"],
    ["Output", `${C.fmtK(req.out)} <small>tok</small>`, `${C.fmtK(req.reasoning)} reasoning`],
    ["Prefill", `${req.prefill_s.toFixed(2)}s`, `${C.fmtK(req.prefill_tps)} tok/s`],
    ["Decode", `${req.decode_s.toFixed(2)}s`, `${C.fmtK(req.decode_tps)} tok/s`],
    ["TTFT", `${req.ttft.toFixed(2)}s`, "time to first token"],
    ["Wall", `${req.wall_s.toFixed(2)}s`, `+${req.t_s.toFixed(1)}s into run`],
    ["Peak seq", C.fmtSeq(req.peak_sequence), "max context in flight"],
    ["Messages", `${req.messages ?? "—"}`, `finish: ${req.finish}`],
  ];
  for (const [l, v, sub] of items) {
    const item = dom("div", "det-item");
    item.appendChild(dom("div", "l", l));
    item.appendChild(dom("div", "v", v));
    if (sub) item.appendChild(dom("div", "sub", sub));
    grid.appendChild(item);
  }
  detailEl.appendChild(grid);

  const wallH = Math.max(req.wall_s, 1e-6);
  const bar = dom("div", "bar-stack");
  const b1 = dom("div"); b1.style.width = (100 * req.prefill_s / wallH) + "%"; b1.style.background = COLORS.sky;
  const b2 = dom("div"); b2.style.width = (100 * req.decode_s / wallH) + "%"; b2.style.background = COLORS.green;
  const b3 = dom("div"); b3.style.width = (100 * req.overhead_s / wallH) + "%"; b3.style.background = COLORS.dim;
  bar.appendChild(b1); bar.appendChild(b2); bar.appendChild(b3);
  detailEl.appendChild(bar);
  detailEl.appendChild(dom("div", "bar-legend",
    `<span><i style="background:${COLORS.sky}"></i>Prefill ${req.prefill_s.toFixed(2)}s</span>` +
    `<span><i style="background:${COLORS.green}"></i>Decode ${req.decode_s.toFixed(2)}s</span>` +
    `<span><i style="background:${COLORS.dim}"></i>Overhead ${req.overhead_s.toFixed(2)}s</span>`));

  detailEl.appendChild(dom("div", "hint-row",
    `${req.effort ? "effort " + req.effort + " · " : ""}native_hash ${req.native_hash || "—"}`));
}

/* ------------------------------------------------------------ select --- */

function selectRequest(i, run) {
  run = run || currentRun();
  if (!run || !run.requests.length) return;
  i = Math.max(0, Math.min(i, run.requests.length - 1));
  if (i === state.selIndex) { renderDetail(run); return; }
  state.selIndex = i;
  document.querySelectorAll("table.reqs tbody tr").forEach(tr => {
    tr.classList.toggle("sel", Number(tr.dataset.idx) === i);
  });
  const selRow = document.querySelector(`table.reqs tbody tr[data-idx="${i}"]`);
  if (selRow) selRow.scrollIntoView({ block: "nearest" });
  for (const h of selectionCharts) h.rerender();
  renderDetail(run);
}

/* ------------------------------------------------------- GPU helpers --- */

function livePoints(run, field) {
  const out = [];
  for (const r of run.live) {
    const v = r[field];
    if (v !== undefined && v !== null && isFinite(v)) out.push({ x: r.t_s, y: v });
  }
  return out;
}

/* ----------------------------------------------------------- view ------ */

function renderRun(run) {
  const main = document.getElementById("main");
  main.innerHTML = "";
  destroyCharts();

  const grid = dom("div", "grid");
  const left = dom("div", "col");
  const right = dom("div", "col");

  const latency = chartCard("Wall-clock per request", "stacked prefill + decode + overhead (seconds)");
  latency.body.appendChild(dom("div"));
  left.appendChild(latency.card);

  const throughput = chartCard("Throughput per request", "prefill (fresh tokens) and decode (output tokens)");
  const prefillBody = dom("div");
  const decodeBody = dom("div");
  throughput.body.appendChild(prefillBody);
  throughput.body.appendChild(decodeBody);
  left.appendChild(throughput.card);

  const tokens = chartCard("Prompt tokens per request", "cached vs fresh — click a bar to inspect");
  tokens.body.appendChild(dom("div"));
  left.appendChild(tokens.card);

  const cache = chartCard("Cache reuse % per request", "cached ÷ prompt");
  cache.body.appendChild(dom("div"));
  left.appendChild(cache.card);

  const tableCard = chartCard("Requests", "click a row or use ↑ / ↓");
  const tableWrap = dom("div", "table-wrap");
  tableWrap.tabIndex = 0;
  tableWrap.setAttribute("aria-label", "Request list");
  tableWrap.appendChild(renderTable(run));
  tableCard.body.appendChild(tableWrap);
  right.appendChild(tableCard.card);

  const detailCard = chartCard("Request detail", "");
  const detailBox = dom("div");
  detailCard.body.appendChild(detailBox);
  right.appendChild(detailCard.card);
  detailEl = detailBox;

  grid.appendChild(left);
  grid.appendChild(right);
  main.appendChild(grid);

  const gpu = dom("div", "col");
  gpu.style.marginTop = "12px";

  const mem = chartCard("GPU memory", "allocated vs capacity (zoomed)");
  mem.body.appendChild(dom("div"));
  gpu.appendChild(mem.card);

  const minis = dom("div", "side-by-side");
  const util = chartCard("GPU util"); util.body.appendChild(dom("div"));
  const power = chartCard("Board power"); power.body.appendChild(dom("div"));
  const temp = chartCard("GPU temp"); temp.body.appendChild(dom("div"));
  minis.appendChild(util.card); minis.appendChild(power.card); minis.appendChild(temp.card);
  gpu.appendChild(minis);

  const bottom = dom("div", "side-by-side");
  const vram = chartCard("VRAM bandwidth", "CUPTI whole-device sampling");
  vram.body.appendChild(dom("div"));
  const acc = chartCard("MTP acceptance", "rolling rate + cumulative");
  acc.body.appendChild(dom("div"));
  bottom.appendChild(vram.card); bottom.appendChild(acc.card);
  gpu.appendChild(bottom);

  const native = chartCard("Cumulative tokens", "engine counters, log scale");
  native.body.appendChild(dom("div"));
  gpu.appendChild(native.card);

  main.appendChild(gpu);

  /* charts */
  const cats = run.requests.map((r, i) => ({ label: String(r.n), raw: r, idx: i }));

  reg(C.drawCatChart(latency.body.querySelector("div"), {
    height: 250,
    legend: [
      { label: "Prefill", color: COLORS.sky, kind: "dot" },
      { label: "Decode", color: COLORS.green, kind: "dot" },
      { label: "Overhead", color: COLORS.dim, kind: "dot" },
    ],
    cats,
    getSelectedIdx: () => state.selIndex,
    series: [
      { name: "Prefill", stack: true, stackIndex: 0, color: COLORS.sky, value: d => d.prefill_s },
      { name: "Decode", stack: true, stackIndex: 1, color: COLORS.green, value: d => d.decode_s },
      { name: "Overhead", stack: true, stackIndex: 2, color: COLORS.dim, value: d => d.overhead_s },
    ],
    yAxis: { format: v => C.fmtSec(v), ticks: 5 },
    xAxis: { label: "request #" },
    tooltip: (req) => `
      <div class="tt-h">Request #${req.n} · ${req.phase}</div>
      <div class="tt-row"><span>Prefill</span><span class="v">${req.prefill_s.toFixed(2)}s → ${C.fmtK(req.prefill_tps)} tok/s</span></div>
      <div class="tt-row"><span>Decode</span><span class="v">${req.decode_s.toFixed(2)}s → ${C.fmtK(req.decode_tps)} tok/s</span></div>
      <div class="tt-row"><span>Overhead</span><span class="v">${req.overhead_s.toFixed(2)}s</span></div>
      <div class="tt-row"><span>Wall</span><span class="v">${req.wall_s.toFixed(2)}s</span></div>`,
    onSelect: i => selectRequest(i, run),
  }), true);

  reg(C.drawCatChart(prefillBody, {
    height: 140,
    title: "Prefill tok/s",
    legend: [{ label: "Prefill tok/s", color: COLORS.sky, kind: "dot" }],
    cats,
    getSelectedIdx: () => state.selIndex,
    series: [{ name: "Prefill tok/s", color: COLORS.sky, value: d => d.prefill_tps }],
    yAxis: { format: v => C.fmtK(v), ticks: 3 },
    tooltip: (req) => `<div class="tt-h">Request #${req.n}</div>
      <div class="tt-row"><span>Prefill</span><span class="v">${C.fmtK(req.prefill_tps)} tok/s</span></div>
      <div class="tt-row"><span>Fresh tokens</span><span class="v">${C.fmtK(req.fresh)} in ${req.prefill_s.toFixed(2)}s</span></div>`,
    onSelect: i => selectRequest(i, run),
  }), true);

  reg(C.drawCatChart(decodeBody, {
    height: 140,
    title: "Decode tok/s",
    legend: [{ label: "Decode tok/s", color: COLORS.green, kind: "dot" }],
    cats,
    getSelectedIdx: () => state.selIndex,
    series: [{ name: "Decode tok/s", color: COLORS.green, value: d => d.decode_tps }],
    yAxis: { format: v => C.fmtK(v), ticks: 3 },
    xAxis: { label: "request #" },
    tooltip: (req) => `<div class="tt-h">Request #${req.n}</div>
      <div class="tt-row"><span>Decode</span><span class="v">${C.fmtK(req.decode_tps)} tok/s</span></div>
      <div class="tt-row"><span>Output</span><span class="v">${C.fmtK(req.out)} tokens in ${req.decode_s.toFixed(2)}s</span></div>`,
    onSelect: i => selectRequest(i, run),
  }), true);

  reg(C.drawCatChart(tokens.body.querySelector("div"), {
    height: 230,
    legend: [
      { label: "Fresh", color: COLORS.sky, kind: "dot" },
      { label: "Cached", color: COLORS.green, kind: "dot" },
    ],
    cats,
    getSelectedIdx: () => state.selIndex,
    series: [
      { name: "Fresh", stack: true, stackIndex: 0, color: COLORS.sky, value: d => d.fresh },
      { name: "Cached", stack: true, stackIndex: 1, color: COLORS.green, value: d => d.cached },
    ],
    yAxis: { format: v => C.fmtK(v), ticks: 5 },
    xAxis: { label: "request #" },
    tooltip: (req) => `<div class="tt-h">Request #${req.n} · ${req.phase}</div>
      <div class="tt-row"><span>Prompt</span><span class="v">${C.fmtK(req.prompt)}</span></div>
      <div class="tt-row"><span>Fresh</span><span class="v">${C.fmtK(req.fresh)}</span></div>
      <div class="tt-row"><span>Cached</span><span class="v">${C.fmtK(req.cached)}</span></div>
      <div class="tt-row"><span>Cache hit</span><span class="v">${req.cache_hit_pct.toFixed(1)}%</span></div>`,
    onSelect: i => selectRequest(i, run),
  }), true);

  // cache reuse area chart (continuous x = request #)
  const maxN = run.requests.length;
  reg(C.drawXyChart(cache.body.querySelector("div"), {
    height: 160,
    legend: [{ label: "Cache hit", color: COLORS.green, kind: "line" }],
    series: [{ name: "Cache hit", type: "area", color: COLORS.green,
               points: run.requests.map(r => ({ x: r.n, y: r.cache_hit_pct })) }],
    xAxis: { format: v => "#" + Math.round(v), ticks: [1, 10, 20, 30, 40, 50, 60, 70, 80].filter(t => t <= maxN), label: "request #" },
    yAxis: { format: v => v.toFixed(0) + "%", min: 0, max: 100, ticks: 4 },
    legendFormat: v => v.toFixed(1) + "%",
    tooltip: (x, pts) => {
      const req = run.requests.find(r => Math.abs(r.n - x) < 0.6) || run.requests[Math.round(x) - 1];
      if (!req) return "";
      return `<div class="tt-h">Request #${req.n} · ${req.phase}</div>
        <div class="tt-row"><span>Cache hit</span><span class="v">${req.cache_hit_pct.toFixed(1)}%</span></div>
        <div class="tt-row"><span>Cached / prompt</span><span class="v">${C.fmtK(req.cached)} / ${C.fmtK(req.prompt)}</span></div>`;
    },
    onSelect: x => {
      const i = run.requests.findIndex(r => Math.abs(r.n - x) < 0.6);
      if (i >= 0) selectRequest(i, run);
    },
  }));

  /* GPU charts */
  reg(C.drawXyChart(mem.body.querySelector("div"), {
    height: 190,
    legend: [{ label: "Memory", color: COLORS.violet, kind: "area" }],
    series: [{ name: "Memory", type: "area", color: COLORS.violet, points: livePoints(run, "memory_gib") }],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => v.toFixed(1) + " GiB", auto: true, ticks: 4, label: "allocated GiB (zoomed)" },
    legendFormat: v => v.toFixed(2) + " GiB",
    tooltip: (x, pts) => {
      const row = run.live.find(r => Math.abs(r.t_s - x) < 0.6);
      return `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
        <div class="tt-row"><span>Memory</span><span class="v">${row ? row.memory_gib.toFixed(2) + " GiB" : "—"}</span></div>
        <div class="tt-row"><span>Context peak</span><span class="v">${row ? C.fmtK(row.context_peak) : "—"}</span></div>`;
    },
  }));

  reg(C.drawXyChart(util.body.querySelector("div"), {
    height: 130,
    margin: { top: 16, right: 10, bottom: 22, left: 44 },
    legend: null,
    series: [{ name: "Util", type: "area", color: COLORS.amber, points: livePoints(run, "util_pct") }],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => Math.round(v) + "%", min: 0, max: 100, ticks: 3 },
    tooltip: (x, pts) => `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
      <div class="tt-row"><span>Util</span><span class="v">${pts[0] ? Math.round(pts[0].p.y) + "%" : "—"}</span></div>`,
  }));

  reg(C.drawXyChart(power.body.querySelector("div"), {
    height: 130,
    margin: { top: 16, right: 10, bottom: 22, left: 44 },
    legend: [{ label: "Power", color: COLORS.rose, kind: "area" }, { label: "Board limit", color: COLORS.slate, kind: "line" }],
    series: [
      { name: "Power", type: "area", color: COLORS.rose, points: livePoints(run, "power_w") },
      { name: "Board limit", type: "line", color: COLORS.slate, dash: true, width: 1.5,
        points: [{ x: run.live[0]?.t_s ?? 0, y: run.summary.board_power_limit_w ?? 575 },
                 { x: run.live[run.live.length - 1]?.t_s ?? 1, y: run.summary.board_power_limit_w ?? 575 }] },
    ],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => Math.round(v) + " W", min: 0, max: 600, ticks: 3 },
    tooltip: (x, pts) => {
      const p = pts.find(x2 => x2.s && x2.s.name === "Power");
      return `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
        <div class="tt-row"><span>Power</span><span class="v">${p ? Math.round(p.p.y) + " W" : "—"}</span></div>`;
    },
  }));

  reg(C.drawXyChart(temp.body.querySelector("div"), {
    height: 130,
    margin: { top: 16, right: 10, bottom: 22, left: 44 },
    legend: null,
    series: [{ name: "Temp", type: "area", color: COLORS.sky, points: livePoints(run, "temperature_c") }],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => Math.round(v) + "°C", auto: true, ticks: 3 },
    tooltip: (x, pts) => `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
      <div class="tt-row"><span>Temp</span><span class="v">${pts[0] ? pts[0].p.y.toFixed(0) + "°C" : "—"}</span></div>`,
  }));

  reg(C.drawXyChart(vram.body.querySelector("div"), {
    height: 150,
    legend: [
      { label: "Read", color: COLORS.rose, kind: "line" },
      { label: "Write", color: COLORS.sky, kind: "line" },
    ],
    series: [
      { name: "Read", type: "line", color: COLORS.rose, width: 1.6,
        points: run.vram.map(r => ({ x: r.t_s, y: r.vram_read_gbps })) },
      { name: "Write", type: "line", color: COLORS.sky, width: 1.6,
        points: run.vram.map(r => ({ x: r.t_s, y: r.vram_write_gbps })) },
    ],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => C.fmtK(v), ticks: 4, label: "GB/s" },
    legendFormat: v => C.fmtK(v),
    tooltip: (x, pts) => {
      const row = run.vram.find(r => Math.abs(r.t_s - x) < 0.6);
      return `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
        <div class="tt-row"><span>Read</span><span class="v">${row ? row.vram_read_gbps.toFixed(1) + " GB/s" : "—"}</span></div>
        <div class="tt-row"><span>Write</span><span class="v">${row ? row.vram_write_gbps.toFixed(1) + " GB/s" : "—"}</span></div>`;
    },
  }));

  const rolling = run.live.filter(r => r.acceptance_pct !== undefined && r.acceptance_pct !== null);
  const cum = run.native.filter(r => r.acceptance_pct_cum !== undefined && r.acceptance_pct_cum !== null);
  reg(C.drawXyChart(acc.body.querySelector("div"), {
    height: 150,
    legend: [
      { label: "Rolling", color: COLORS.green, kind: "line" },
      { label: "Cumulative", color: COLORS.slate, kind: "line" },
    ],
    series: [
      { name: "Rolling", type: "line", color: COLORS.green, width: 1.7,
        points: rolling.map(r => ({ x: r.t_s, y: r.acceptance_pct })) },
      { name: "Cumulative", type: "line", color: COLORS.slate, width: 1.7, dash: true,
        points: cum.map(r => ({ x: r.t_s, y: r.acceptance_pct_cum })) },
    ],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => v.toFixed(0) + "%", min: 0, max: 100, ticks: 4 },
    legendFormat: v => v.toFixed(1) + "%",
    tooltip: (x, pts) => {
      const rr = rolling.find(r => Math.abs(r.t_s - x) < 0.6);
      const cr = cum.find(r => Math.abs(r.t_s - x) < 0.6);
      return `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
        <div class="tt-row"><span>Rolling</span><span class="v">${rr ? rr.acceptance_pct.toFixed(1) + "%" : "—"}</span></div>
        <div class="tt-row"><span>Cumulative</span><span class="v">${cr ? cr.acceptance_pct_cum.toFixed(1) + "%" : "—"}</span></div>`;
    },
  }));

  reg(C.drawXyChart(native.body.querySelector("div"), {
    height: 180,
    legend: [
      { label: "Prompt", color: COLORS.sky, kind: "line" },
      { label: "Generation", color: COLORS.green, kind: "line" },
    ],
    series: [
      { name: "Prompt", type: "line", color: COLORS.sky, width: 1.6,
        points: run.native.map(r => ({ x: r.t_s, y: Math.max(r.prompt_total, 1) })) },
      { name: "Generation", type: "line", color: COLORS.green, width: 1.6,
        points: run.native.map(r => ({ x: r.t_s, y: Math.max(r.generation_tokens_total, 1) })) },
    ],
    xAxis: { format: v => C.fmtTimeShort(v) },
    yAxis: { format: v => C.fmtK(v), log: true, ticks: 4, label: "cumulative tokens" },
    legendFormat: v => C.fmtK(v),
    tooltip: (x, pts) => {
      const row = run.native.find(r => Math.abs(r.t_s - x) < 0.6);
      return `<div class="tt-h">t = ${C.fmtTimeShort(x)}</div>
        <div class="tt-row"><span>Prompt</span><span class="v">${row ? C.fmtK(row.prompt_total) : "—"}</span></div>
        <div class="tt-row"><span>Generation</span><span class="v">${row ? C.fmtK(row.generation_tokens_total) : "—"}</span></div>`;
    },
  }));

  /* table wiring */
  tableWrap.addEventListener("click", ev => {
    const tr = ev.target.closest("tr");
    if (!tr || tr.dataset.idx === undefined) return;
    selectRequest(Number(tr.dataset.idx), run);
  });
  tableWrap.addEventListener("keydown", ev => {
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const d = ev.key === "ArrowDown" ? 1 : -1;
      selectRequest(Math.max(0, Math.min(run.requests.length - 1, state.selIndex + d)), run);
    }
  });

  renderDetail(run);
}

/* ---------------------------------------------------------- compare ---- */

function renderCompare() {
  const main = document.getElementById("main");
  main.innerHTML = "";
  destroyCharts();

  const runs = state.bundle.runs;
  const [a, b] = [runs[0], runs[1]];
  if (!a || !b) { main.appendChild(dom("div", "empty", "Need at least two runs.")); return; }

  const card = chartCard("Side-by-side comparison", "weighted prefill/decode tok/s use total fresh and output tokens");
  const wrap = dom("div", "scroll-x");
  const tbl = dom("table", "compare-table");
  tbl.innerHTML = `<thead><tr><th>Metric</th><th>${a.name}</th><th>${b.name}</th><th>Δ (B vs A)</th></tr></thead>`;
  const body = dom("tbody");
  const rows = [
    ["Requests", a.summary.n_requests, b.summary.n_requests, v => String(v), "higher"],
    ["Messages", a.summary.total_messages, b.summary.total_messages, v => C.fmtK(v), "higher"],
    ["Prompt tokens", a.summary.total_prompt, b.summary.total_prompt, v => C.fmtK(v), "higher"],
    ["Cached tokens", a.summary.total_cached, b.summary.total_cached, v => C.fmtK(v), "higher"],
    ["Fresh tokens", a.summary.total_fresh, b.summary.total_fresh, v => C.fmtK(v), "neutral"],
    ["Cache hit", a.summary.cache_hit_pct, b.summary.cache_hit_pct, v => v.toFixed(1) + "%", "higher"],
    ["Output tokens", a.summary.total_out, b.summary.total_out, v => C.fmtK(v), "higher"],
    ["Reasoning share", a.summary.total_reasoning / a.summary.total_out * 100, b.summary.total_reasoning / b.summary.total_out * 100, v => v.toFixed(0) + "%", "neutral"],
    ["Sum wall", a.summary.total_wall_s, b.summary.total_wall_s, v => v.toFixed(1) + "s", "lower"],
    ["Wall span", a.summary.span_s, b.summary.span_s, v => v.toFixed(1) + "s", "lower"],
    ["Prefill tok/s (weighted)", a.summary.avg_prefill_tps, b.summary.avg_prefill_tps, v => C.fmtK(v), "higher"],
    ["Decode tok/s (weighted)", a.summary.avg_decode_tps, b.summary.avg_decode_tps, v => C.fmtK(v), "higher"],
    ["Avg TTFT", a.summary.avg_ttft, b.summary.avg_ttft, v => v.toFixed(2) + "s", "lower"],
    ["Peak context", a.summary.context_peak, b.summary.context_peak, v => C.fmtK(v), "neutral"],
    ["MTP acceptance", a.summary.acceptance_pct ?? 0, b.summary.acceptance_pct ?? 0, v => v.toFixed(1) + "%", "higher"],
    ["MTP accepted", a.summary.mtp_accepted_total, b.summary.mtp_accepted_total, v => C.fmtK(v), "higher"],
    ["MTP drafted", a.summary.mtp_drafted_total, b.summary.mtp_drafted_total, v => C.fmtK(v), "higher"],
    ["Peak GPU util", a.summary.peak_util_pct ?? 0, b.summary.peak_util_pct ?? 0, v => Math.round(v) + "%", "neutral"],
    ["Peak power", a.summary.peak_power_w ?? 0, b.summary.peak_power_w ?? 0, v => Math.round(v) + " W", "neutral"],
    ["Peak temp", a.summary.peak_temp_c ?? 0, b.summary.peak_temp_c ?? 0, v => Math.round(v) + "°C", "neutral"],
  ];
  for (const [label, va, vb, fmt, better] of rows) {
    const tr = dom("tr");
    const delta = va ? (vb - va) / va : null;
    let chipCls = "neutral", chipTxt = "—";
    if (delta !== null && isFinite(delta)) {
      const pctTxt = (delta >= 0 ? "+" : "") + (delta * 100).toFixed(1) + "%";
      if (better === "neutral") { chipCls = "neutral"; chipTxt = pctTxt; }
      else if (better === "higher") { chipCls = delta >= 0 ? "good" : "bad"; chipTxt = pctTxt; }
      else { chipCls = delta <= 0 ? "good" : "bad"; chipTxt = pctTxt; }
    }
    tr.innerHTML = `<td>${label}</td><td>${fmt(va)}</td><td>${fmt(vb)}</td><td><span class="delta ${chipCls}">${chipTxt}</span></td>`;
    body.appendChild(tr);
  }
  tbl.appendChild(body);
  wrap.appendChild(tbl);
  card.body.appendChild(wrap);
  main.appendChild(card.card);

  const phaseRow = dom("div", "side-by-side");
  for (const run of runs) {
    const c = chartCard(`Phase breakdown — ${run.name}`, "");
    const tbl2 = dom("table", "phase-table");
    tbl2.innerHTML = `<thead><tr><th>Phase</th><th>n</th><th>Hit%</th><th>Prefill</th><th>Decode</th><th>TTFT</th><th>Out</th></tr></thead>`;
    const body2 = dom("tbody");
    for (const p of run.summary.phases) {
      const tr = dom("tr");
      tr.innerHTML = `<td>${p.phase}</td><td>${p.n}</td><td>${p.cache_hit_pct.toFixed(0)}%</td>
        <td>${C.fmtK(p.prefill_tps)}</td><td>${C.fmtK(p.decode_tps)}</td><td>${p.avg_ttft.toFixed(2)}s</td><td>${C.fmtK(p.out)}</td>`;
      body2.appendChild(tr);
    }
    tbl2.appendChild(body2);
    c.body.appendChild(tbl2);
    phaseRow.appendChild(c.card);
  }
  main.appendChild(phaseRow);

  const chartsRow = dom("div", "side-by-side");
  for (const run of runs) {
    const c = chartCard(`Decode tok/s per phase — ${run.name}`, "");
    const body3 = dom("div");
    c.body.appendChild(body3);
    chartsRow.appendChild(c.card);
    const phases = run.summary.phases;
    reg(C.drawCatChart(body3, {
      height: 190,
      legend: null,
      cats: phases.map((p, j) => ({ label: phaseShort(p.phase), raw: p, idx: j })),
      series: [{ name: "Decode tok/s", color: COLORS.green, value: d => d.decode_tps }],
      yAxis: { format: v => C.fmtK(v), ticks: 4 },
      xAxis: { label: "phase" },
      tooltip: (p) => `<div class="tt-h">${p.phase}</div>
        <div class="tt-row"><span>n</span><span class="v">${p.n}</span></div>
        <div class="tt-row"><span>Decode</span><span class="v">${C.fmtK(p.decode_tps)} tok/s</span></div>
        <div class="tt-row"><span>Cache hit</span><span class="v">${p.cache_hit_pct.toFixed(1)}%</span></div>`,
    }));
  }
  main.appendChild(chartsRow);
}

/* ----------------------------------------------------------- shell ----- */

function renderPills() {
  const nav = document.getElementById("pills");
  nav.innerHTML = "";
  for (const run of state.bundle.runs) {
    const btn = dom("button", "pill" + (state.view === run.id ? " active" : ""),
                  `${run.name}<span class="cnt">${run.summary.n_requests} req</span>`);
    btn.addEventListener("click", () => { state.view = run.id; state.selIndex = 0; render(); });
    nav.appendChild(btn);
  }
  if (state.bundle.runs.length >= 2) {
    const btn = dom("button", "pill" + (state.view === "compare" ? " active" : ""), "Compare runs");
    btn.addEventListener("click", () => { state.view = "compare"; render(); });
    nav.appendChild(btn);
  }
}

function renderFooter() {
  const total = state.bundle.runs.reduce((a, r) =>
    a + r.requests.length + r.live.length + r.native.length + r.vram.length, 0);
  document.getElementById("footer").textContent =
    `Parsed from ${state.bundle.runs.length} runs · ${C.fmtK(total)} log samples rendered · generated ${state.bundle.generated_at} · fully offline`;
}

function renderMeta() {
  const meta = document.getElementById("run-meta");
  if (state.view === "compare") {
    meta.textContent = "Side-by-side of both benchmark runs · BLACKFURY Inkling 2 Mini Beta D2 · 131072 ctx · 575 W board";
    return;
  }
  const r = currentRun();
  if (!r) { meta.textContent = ""; return; }
  const s = r.summary;
  meta.textContent = `${r.name} · ${s.model || ""} · ${(s.max_context_limit).toLocaleString()} ctx · ${Math.round(s.board_power_limit_w)} W board`;
}

function render() {
  renderPills();
  renderMeta();
  renderKpis();
  if (state.view === "compare") renderCompare();
  else renderRun(currentRun());
  renderFooter();
}

async function init() {
  const res = await fetch("/api/bundle", { cache: "no-store" });
  if (!res.ok) throw new Error(`bundle fetch failed: ${res.status}`);
  state.bundle = await res.json();
  state.view = state.bundle.runs[0] ? state.bundle.runs[0].id : "compare";
  state.selIndex = 0;
  render();
}

init().catch(err => {
  document.getElementById("main").innerHTML = `<div class="empty">failed to load data: ${err.message}</div>`;
});
