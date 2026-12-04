/* ---------------------------------------------------------------------------
 * charts.js — dependency-free SVG charts for the benchmark viewer.
 *
 * drawXyChart(container, cfg)  — continuous-x line/area chart (timelines)
 * drawCatChart(container, cfg) — discrete-category bar chart (per request)
 *
 * Both: nice ticks (optional log scale), light gridlines, HTML tooltip,
 * optional click callback, ResizeObserver-driven re-render.
 * --------------------------------------------------------------------------- */

const SVGNS = "http://www.w3.org/2000/svg";

function el(name, attrs, parent, ...children) {
  const node = document.createElementNS(SVGNS, name);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    parent?.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function html(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined) continue;
    if (k === "className") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, String(v));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

function fmtTimeShort(s) {
  if (s < 60) return `${Math.round(s)}s`;
  const m = Math.floor(s / 60), sec = Math.round(s % 60);
  return `${m}m ${sec}s`;
}

function niceStep(span, count) {
  const raw = span / Math.max(count, 1);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  return (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
}

function niceTicks(min, max, count = 5) {
  if (!isFinite(min) || !isFinite(max)) return [];
  if (min === max) { min -= 1; max += 1; }
  const step = niceStep(max - min, count);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step * 0.5; v += step) ticks.push(Math.round(v * 1e12) / 1e12);
  return ticks;
}

function logTicks(min, max) {
  const ticks = [];
  for (let p = Math.floor(Math.log10(min)); p <= Math.ceil(Math.log10(max)); p++) {
    for (const m of [1, 2, 5]) {
      const v = m * Math.pow(10, p);
      if (v >= min && v <= max) ticks.push(v);
    }
  }
  return ticks;
}

function makeTooltip(container) {
  const tip = html("div", { className: "tooltip", style: "display:none" });
  container.appendChild(tip);
  return {
    show(htmlStr, x, y, containerW, containerH) {
      tip.innerHTML = htmlStr;
      tip.style.display = "block";
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = x + 14, top = Math.max(4, y - th / 2);
      if (left + tw > containerW - 6) left = Math.max(4, x - tw - 14);
      if (top + th > containerH - 4) top = containerH - th - 4;
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    },
    hide() { tip.style.display = "none"; },
  };
}

function makeLegend(head, legend) {
  if (!legend) return;
  const div = html("div", { className: "legend" });
  for (let i = 0; i < legend.length; i++) {
    const item = legend[i];
    const lineOnly = item.kind === "line";
    const dot = html("i", { className: lineOnly ? "line" : "dot", style: `background:${item.color}` });
    const key = html("span", { className: "key" }, dot, " ", item.label);
    div.appendChild(key);
  }
  head.appendChild(div);
}

/* --- continuous-x charts (lines/areas) ────────────────────────────────── */

function drawXyChart(container, cfg) {
  container.innerHTML = "";
  container.classList.add("chart-wrap");
  if (cfg.title || cfg.legend) {
    const head = html("div", { className: "chart-title" });
    if (cfg.title) head.appendChild(html("span", { className: "t" }, cfg.title));
    if (cfg.legend) makeLegend(head, cfg.legend);
    container.appendChild(head);
  }
  const height = cfg.height || 240;
  const margin = cfg.margin || { top: 6, right: 16, bottom: 30, left: 62 };
  const svg = el("svg", { class: "chart-svg", width: "100%", height: String(height) });
  container.appendChild(svg);
  const tip = makeTooltip(container);

  const yFmt = cfg.yAxis?.format || (v => String(v));
  const xFmt = cfg.xAxis?.format || fmtTimeShort;

  const render = () => {
    svg.innerHTML = "";
    // clear previous legend values
    container.querySelectorAll(".legend b.mono").forEach(b => b.remove());

    const W = Math.max(container.clientWidth, 160);
    const H = height;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const plotW = Math.max(10, W - margin.left - margin.right);
    const plotH = Math.max(10, H - margin.top - margin.bottom);

    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const s of cfg.series) for (const p of s.points) {
      if (p.x < xMin) xMin = p.x;
      if (p.x > xMax) xMax = p.x;
      if (p.y < yMin) yMin = p.y;
      if (p.y > yMax) yMax = p.y;
    }
    if (!isFinite(xMin)) { xMin = 0; xMax = 1; }
    if (xMin === xMax) { xMin -= 1; xMax += 1; }
    if (cfg.xAxis?.min !== undefined) xMin = cfg.xAxis.min;
    if (cfg.xAxis?.max !== undefined) xMax = cfg.xAxis.max;

    const log = !!cfg.yAxis?.log;
    if (log) {
      yMin = Math.max(yMin > 0 ? yMin : 1, cfg.yAxis?.logMin ?? 1e-3);
      yMax = Math.max(yMax > 0 ? yMax : 1, yMin * 1.05);
      if (cfg.yAxis?.min !== undefined) yMin = cfg.yAxis.min;
      if (cfg.yAxis?.max !== undefined) yMax = cfg.yAxis.max;
    } else {
      if (cfg.yAxis?.min !== undefined) yMin = cfg.yAxis.min;
      if (cfg.yAxis?.max !== undefined) yMax = cfg.yAxis.max;
      if (!isFinite(yMin)) yMin = 0;
      if (!isFinite(yMax)) yMax = 1;
      if (cfg.yAxis?.auto) {
        if (yMin === yMax) { yMin = yMin - 1; yMax = yMax + 1; }
        const pad = (yMax - yMin) * 0.12;
        yMin = yMin - pad; yMax = yMax + pad;
      } else {
        yMin = Math.min(yMin, 0);
        const pad = (yMax - yMin) * 0.08;
        yMax = yMax + pad;
      }
    }

    const yTicks = log ? logTicks(yMin, yMax) : niceTicks(yMin, yMax, cfg.yAxis?.ticks ?? 5);
    const xTicks = cfg.xAxis?.ticks || (() => {
      const step = niceStep(xMax - xMin, 6);
      const lo = Math.ceil(xMin / step) * step;
      const arr = [];
      for (let v = lo; v <= xMax + step * 0.5; v += step) arr.push(v);
      return arr;
    })();

    const xScale = v => margin.left + (plotW * (v - xMin)) / (xMax - xMin || 1);
    const yScale = v => {
      if (log) {
        const lMin = Math.log10(yMin), lMax = Math.log10(yMax);
        const f = (Math.log10(Math.max(v, 1e-9)) - lMin) / (lMax - lMin || 1);
        return margin.top + plotH * (1 - f);
      }
      return margin.top + plotH * (1 - (v - yMin) / (yMax - yMin || 1));
    };

    const g = el("g", {}, svg);
    const axisG = el("g", {}, g);

    for (const t of yTicks) {
      const y = yScale(t);
      if (y < margin.top - 1 || y > margin.top + plotH + 1) continue;
      el("line", { x1: margin.left, x2: margin.left + plotW, y1: y, y2: y, class: "gridline" }, axisG);
      el("text", { x: margin.left - 7, y: y + 3.5, class: "axis-text", "text-anchor": "end" }, axisG, yFmt(t));
    }
    for (const t of xTicks) {
      const x = xScale(t);
      if (x < margin.left - 2 || x > margin.left + plotW + 2) continue;
      el("line", { x1: x, x2: x, y1: margin.top + plotH, y2: margin.top + plotH + 4, class: "axis-line" }, axisG);
      el("text", { x: x, y: margin.top + plotH + 17, class: "axis-text", "text-anchor": "middle" }, axisG, xFmt(t));
    }
    el("line", { x1: margin.left, x2: margin.left + plotW, y1: margin.top + plotH, y2: margin.top + plotH, class: "axis-line" }, axisG);

    if (cfg.yAxis?.label) {
      el("text", { x: margin.left, y: 1, class: "axis-label", "text-anchor": "start" }, axisG, cfg.yAxis.label);
    }

    // series
    for (const s of cfg.series) {
      const pts = s.points.filter(p => p && isFinite(p.x) && isFinite(p.y));
      if (pts.length < 1) continue;
      const pathD = pts.map((p, i) => `${i ? "L" : "M"}${xScale(p.x).toFixed(2)},${yScale(p.y).toFixed(2)}`).join(" ");
      if (s.type === "area") {
        const first = pts[0], last = pts[pts.length - 1];
        const areaD = `${pathD} L${xScale(last.x).toFixed(2)},${(margin.top + plotH).toFixed(2)} L${xScale(first.x).toFixed(2)},${(margin.top + plotH).toFixed(2)} Z`;
        el("path", { d: areaD, fill: s.color, opacity: 0.16 }, g);
        el("path", { d: pathD, fill: "none", stroke: s.color, "stroke-width": s.width || 2, "stroke-linejoin": "round" }, g);
      } else {
        el("path", { d: pathD, fill: "none", stroke: s.color, "stroke-width": s.width || 2,
                     "stroke-dasharray": s.dash ? "5 4" : null, "stroke-linejoin": "round" }, g);
      }
    }

    // legend latest-value chips (clear first)
    const legendNode = container.querySelector(".legend");
    if (legendNode && cfg.legend) {
      cfg.legend.forEach((item, i) => {
        const key = legendNode.querySelectorAll(".key")[i];
        if (!key) return;
        const matches = cfg.series.filter(s => s.name === item.label);
        if (!matches.length) return;
        const last = matches[0].points[matches[0].points.length - 1];
        if (!last) return;
        const val = html("b", { className: "mono", style: "font-variant-numeric:tabular-nums" },
                        (cfg.legendFormat || ((v) => String(v)))(last.y));
        key.appendChild(val);
      });
    }

    const guide = el("line", { y1: margin.top, y2: margin.top + plotH, class: "hover-line", opacity: 0 }, g);
    const overlay = el("rect", { x: margin.left, y: margin.top, width: plotW, height: plotH,
                                 fill: "transparent", style: "cursor: crosshair" }, g);

    const findPoints = mx => {
      const fx = Math.max(0, Math.min(1, (mx - margin.left) / plotW));
      const xVal = xMin + fx * (xMax - xMin);
      return cfg.series.map(s => {
        let best = null, bestD = Infinity;
        for (const p of s.points) { const d = Math.abs(p.x - xVal); if (d < bestD) { bestD = d; best = p; } }
        return { s, p: best };
      }).filter(x => x.p);
    };

    overlay.addEventListener("pointermove", ev => {
      const rect = container.getBoundingClientRect();
      const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
      if (mx < margin.left || mx > margin.left + plotW) { tip.hide(); guide.setAttribute("opacity", "0"); return; }
      guide.setAttribute("x1", mx); guide.setAttribute("x2", mx); guide.setAttribute("opacity", "1");
      const pts = findPoints(mx);
      if (pts.length) {
        const xVal = pts.reduce((a, x) => (x.p.x > a ? x.p.x : a), -Infinity);
        tip.show(cfg.tooltip ? cfg.tooltip(xVal, pts) : "", mx, my, W, H);
      }
    });
    overlay.addEventListener("pointerleave", () => { tip.hide(); guide.setAttribute("opacity", "0"); });
    overlay.addEventListener("click", ev => {
      if (!cfg.onSelect) return;
      const rect = container.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      if (mx < margin.left || mx > margin.left + plotW) return;
      const pts = findPoints(mx);
      if (pts.length) { const cx = pts.reduce((a, x) => (x.p.x > a ? x.p.x : a), -Infinity); cfg.onSelect(cx); }
    });
  };

  render();
  const ro = new ResizeObserver(() => requestAnimationFrame(render));
  ro.observe(container);
  return { rerender: () => render(), destroy: () => ro.disconnect() };
}

/* --- discrete-category charts (per-request bars) ───────────────────────── */

function drawCatChart(container, cfg) {
  container.innerHTML = "";
  container.classList.add("chart-wrap");
  if (cfg.title || cfg.legend) {
    const head = html("div", { className: "chart-title" });
    if (cfg.title) head.appendChild(html("span", { className: "t" }, cfg.title));
    if (cfg.legend) makeLegend(head, cfg.legend);
    container.appendChild(head);
  }
  const height = cfg.height || 220;
  const margin = cfg.margin || { top: 8, right: 16, bottom: 30, left: 62 };
  const svg = el("svg", { class: "chart-svg", width: "100%", height: String(height) });
  container.appendChild(svg);
  const tip = makeTooltip(container);
  const cats = cfg.cats || [];
  const n = cats.length;
  const yFmt = cfg.yAxis?.format || (v => String(v));

  const render = () => {
    svg.innerHTML = "";
    const W = Math.max(container.clientWidth, 160);
    const H = height;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const plotW = Math.max(10, W - margin.left - margin.right);
    const plotH = Math.max(10, H - margin.top - margin.bottom);

    let yMax = 0;
    for (let i = 0; i < n; i++) {
      if (cfg.series.some(s => s.stack)) {
        let sum = 0;
        for (const s of cfg.series) { if (s.stack) sum += Math.max(0, s.value(cats[i].raw, i)); }
        yMax = Math.max(yMax, sum);
      } else {
        for (const s of cfg.series) yMax = Math.max(yMax, s.value(cats[i].raw, i));
      }
    }
    if (cfg.yAxis?.max !== undefined) yMax = cfg.yAxis.max;
    let yMin = cfg.yAxis?.min !== undefined ? cfg.yAxis.min : 0;
    if (yMax <= yMin) yMax = yMin + 1;
    const ticks = niceTicks(yMin, yMax, cfg.yAxis?.ticks ?? 5);
    yMax = Math.max(yMax, ticks[ticks.length - 1] ?? yMax);
    const yScale = v => margin.top + plotH * (1 - (v - yMin) / (yMax - yMin || 1));
    const band = plotW / n;
    const barW = Math.max(2, Math.min(band * 0.72, 64));
    const xCenter = i => margin.left + band * (i + 0.5);

    const g = el("g", {}, svg);
    const axisG = el("g", {}, g);
    for (const t of ticks) {
      const y = yScale(t);
      if (y < margin.top - 1 || y > margin.top + plotH + 1) continue;
      el("line", { x1: margin.left, x2: margin.left + plotW, y1: y, y2: y, class: "gridline" }, axisG);
      el("text", { x: margin.left - 7, y: y + 3.5, class: "axis-text", "text-anchor": "end" }, axisG, yFmt(t));
    }
    el("line", { x1: margin.left, x2: margin.left + plotW, y1: margin.top + plotH, y2: margin.top + plotH, class: "axis-line" }, axisG);

    const maxLabels = Math.max(4, Math.floor(plotW / 58));
    const step = Math.max(1, Math.ceil(n / maxLabels));
    for (let i = 0; i < n; i += step) {
      el("text", { x: xCenter(i), y: margin.top + plotH + 17, class: "axis-text", "text-anchor": "middle" }, axisG,
                  String(cats[i].label));
    }
    if (cfg.xAxis?.label) {
      el("text", { x: margin.left + plotW / 2, y: H - 1, class: "axis-label", "text-anchor": "middle" }, axisG, cfg.xAxis.label);
    }

    const barsG = el("g", {}, g);
    if (cfg.series.some(s => s.stack)) {
      // stacked segments
      for (let i = 0; i < n; i++) {
        let base = 0;
        const sorted = [...cfg.series].filter(s => s.stack).sort((a, b) => (a.stackIndex ?? 0) - (b.stackIndex ?? 0));
        for (const s of sorted) {
          const v = Math.max(0, s.value(cats[i].raw, i));
          if (v <= 0 && base <= 0) { base += v; continue; }
          if (v <= 0 && base > 0) { base += v; continue; }
          const x = xCenter(i) - barW / 2;
          const top = yScale(base + v), bottom = yScale(base);
          const participating = Math.max(0, bottom - top);
          if (participating > 0) {
            el("rect", { x, y: top, width: barW, height: participating, fill: s.color, "data-idx": i, class: "bar" }, barsG);
          }
          base += v;
        }
      }
    } else {
      for (const s of cfg.series) {
        for (let i = 0; i < n; i++) {
          const v = Math.max(0, s.value(cats[i].raw, i));
          if (v <= 0) continue;
          const x = xCenter(i) - barW / 2;
          const y = yScale(v), h = Math.max(1, yScale(yMin) - y);
          el("rect", { x, y, width: barW, height: h, fill: s.color, rx: Math.min(2.5, barW / 3), "data-idx": i, class: "bar" }, barsG);
        }
      }
    }

    const hl = el("rect", { y: margin.top, height: plotH, class: "band-hl", opacity: 0 }, g);
    const selBand = el("rect", { y: margin.top, height: plotH, class: "band-sel", rx: 4, opacity: 0 }, g);
    const overlay = el("rect", { x: margin.left, y: margin.top, width: plotW, height: plotH, fill: "transparent", style: "cursor:pointer" }, g);

    const showSelection = () => {
      const i = cfg.getSelectedIdx ? cfg.getSelectedIdx() : cfg.selectedIdx;
      if (i === undefined || i === null || i < 0 || i >= n) { selBand.setAttribute("opacity", "0"); return; }
      selBand.setAttribute("x", margin.left + i * band + 1);
      selBand.setAttribute("width", Math.max(2, band - 2));
      selBand.setAttribute("opacity", "1");
    };
    showSelection();

    const highlight = i => {
      if (i === -1 || i === undefined || i === null) { hl.setAttribute("opacity", "0"); return; }
      // selection band stays visible under hover
      hl.setAttribute("x", margin.left + i * band);
      hl.setAttribute("width", band);
      hl.setAttribute("opacity", "1");
    };

    overlay.addEventListener("pointermove", ev => {
      const rect = container.getBoundingClientRect();
      const mx = ev.clientX - rect.left, my = ev.clientY - rect.top;
      const i = Math.floor((mx - margin.left) / band);
      if (i < 0 || i >= n) { tip.hide(); highlight(-1); return; }
      highlight(i);
      if (cfg.tooltip) tip.show(cfg.tooltip(cats[i].raw, i, cats), mx, my, W, H);
    });
    overlay.addEventListener("pointerleave", () => { tip.hide(); highlight(-1); });
    overlay.addEventListener("click", ev => {
      if (!cfg.onSelect) return;
      const rect = container.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const i = Math.floor((mx - margin.left) / band);
      if (i >= 0 && i < n) cfg.onSelect(i);
    });
  };

  render();
  const ro = new ResizeObserver(() => requestAnimationFrame(render));
  ro.observe(container);
  return { rerender: () => render(), destroy: () => ro.disconnect() };
}

/* --- formatters ────────────────────────────────────────────────────────── */

function fmtK(v) {
  if (!isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
  if (a >= 100) return Math.round(v).toString();
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(a < 1 ? 2 : 1).replace(/\.0$/, "");
}

function fmtFixed(v, digits = 1) { return v == null ? "—" : v.toFixed(digits); }
function fmtPct(v) { return v == null ? "—" : v.toFixed(1) + "%"; }
function fmtSec(v) { return v == null ? "—" : (v < 10 ? v.toFixed(1) + "s" : v.toFixed(0) + "s"); }
function fmtW(v) { return v == null ? "—" : Math.round(v) + " W"; }
function fmtGib(v) { return v == null ? "—" : v.toFixed(2) + " GiB"; }
function fmtGbps(v) { return v == null ? "—" : (v >= 100 ? v.toFixed(0) + " GB/s" : v.toFixed(1) + " GB/s"); }
function fmtMs(v) { return v == null ? "—" : (v >= 1000 ? (v / 1000).toFixed(2) + "s" : Math.round(v) + "ms"); }
function fmtSeq(v) {
  if (v == null) return "—";
  return v >= 100000 ? (v / 1000).toFixed(0) + "k" : v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(Math.round(v));
}
function toTitleCase(s) {
  return String(s || "").toLowerCase().replace(/(^|[-_\s])([a-z0-9])/g, (m, sep, c) => sep + c.toUpperCase());
}

window.Charts = {
  drawXyChart, drawCatChart,
  fmtK, fmtFixed, fmtPct, fmtSec, fmtW, fmtGib, fmtGbps, fmtMs, fmtSeq, fmtTimeShort,
  niceTicks, niceStep, logTicks, toTitleCase, el, html,
};
