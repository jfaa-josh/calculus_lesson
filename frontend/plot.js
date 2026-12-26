// A small plotting helper that draws SVG graphs with a hover readout.

const DEFAULT_WIDTH = 860;
const MARGIN = { top: 14, right: 24, bottom: 52, left: 74 };
const SVG = "http://www.w3.org/2000/svg";

function add(parent, tag, attributes = {}, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}

function drawMark(parent, kind, x, y, color, size) {
  if (kind === "x") {
    const s = size ?? 5;
    add(parent, "path", {
      d: `M${x - s},${y - s}L${x + s},${y + s}M${x - s},${y + s}L${x + s},${y - s}`,
      stroke: color, "stroke-width": 2.5, "stroke-linecap": "round",
    });
  } else {
    // The white edge keeps dots separate from each other and from lines.
    add(parent, "circle", { cx: x, cy: y, r: size ?? 4.5, fill: color, stroke: "white", "stroke-width": 1.5 });
  }
}

/**
 * Draw a graph inside `container`, replacing what was there.
 *
 * options: title, label, x: {min, max, ticks: [[value, text]], title}, y: {same}, width, height,
 *   series: [{kind: "line" | "area" | "dots" | "x", name, color, points: [[x, y]],
 *             width, dash, size, legend, hover}],
 *   guides: [x], notes: [{x, y, lines, below, gap, anchor, dx}], describeX(x), describeY(y)
 */
export function drawPlot(container, options) {
  const { x, y, series, width = DEFAULT_WIDTH, height = 340 } = options;
  const right = width - MARGIN.right;
  const bottom = height - MARGIN.bottom;
  const toX = (v) => MARGIN.left + ((v - x.min) / (x.max - x.min)) * (right - MARGIN.left);
  const toY = (v) => bottom - ((v - y.min) / (y.max - y.min)) * (bottom - MARGIN.top);

  container.replaceChildren();
  container.classList.add("plot");
  if (options.title) {
    const title = document.createElement("div");
    title.className = "plot-title";
    title.textContent = options.title;
    container.append(title);
  }

  const shown = series.filter((s) => s.legend !== false);
  if (shown.length > 1 || options.showLegend) {
    const legend = document.createElement("div");
    legend.className = "legend";
    for (const s of shown) {
      const item = document.createElement("span");
      const key = document.createElementNS(SVG, "svg");
      key.setAttribute("viewBox", "0 0 24 14");
      key.setAttribute("aria-hidden", "true");
      if (s.kind === "line") add(key, "line", { x1: 1, x2: 23, y1: 7, y2: 7, stroke: s.color, "stroke-width": 4, "stroke-dasharray": s.dash ? "6 3" : "none" });
      else if (s.kind === "area") add(key, "rect", { x: 2, y: 1, width: 20, height: 12, fill: s.color, opacity: 0.25 });
      else drawMark(key, s.kind, 12, 7, s.color, s.kind === "x" ? 5 : 4);
      item.append(key, s.name);
      legend.append(item);
    }
    container.append(legend);
  }

  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", options.label);
  container.append(svg);

  for (const [value, text] of y.ticks) {
    add(svg, "line", { x1: MARGIN.left, x2: right, y1: toY(value), y2: toY(value), class: value === 0 ? "axis" : "grid" });
    add(svg, "text", { x: MARGIN.left - 8, y: toY(value) + 5, "text-anchor": "end" }, text);
  }
  for (const [value, text] of x.ticks) {
    add(svg, "line", { x1: toX(value), x2: toX(value), y1: bottom, y2: bottom + 5, class: "axis" });
    add(svg, "text", { x: toX(value), y: bottom + 21, "text-anchor": "middle" }, text);
  }
  add(svg, "line", { x1: MARGIN.left, x2: right, y1: bottom, y2: bottom, class: "axis" });
  add(svg, "text", { x: (MARGIN.left + right) / 2, y: height - 6, "text-anchor": "middle", class: "axis-title" }, x.title);
  const middle = (MARGIN.top + bottom) / 2;
  add(svg, "text", { x: 16, y: middle, "text-anchor": "middle", transform: `rotate(-90 16 ${middle})`, class: "axis-title" }, y.title);

  for (const value of options.guides ?? []) {
    add(svg, "line", { x1: toX(value), x2: toX(value), y1: MARGIN.top, y2: bottom, class: "guide" });
  }

  // Keep lines that leave the graph from drawing over the labels.
  const clipId = `clip-${container.id || Math.random().toString(36).slice(2)}`;
  const clip = add(add(svg, "defs"), "clipPath", { id: clipId });
  add(clip, "rect", { x: MARGIN.left, y: 0, width: right - MARGIN.left + 10, height: bottom + 4 });
  const marks = add(svg, "g", { "clip-path": `url(#${clipId})` });

  for (const s of series) {
    if (!s.points.length) continue;
    const path = s.points.map(([px, py]) => `${toX(px).toFixed(1)},${toY(py).toFixed(1)}`).join("L");
    if (s.kind === "line") {
      add(marks, "path", {
        d: `M${path}`, fill: "none", stroke: s.color, "stroke-width": s.width ?? 3,
        "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": s.dash ?? "none",
      });
    } else if (s.kind === "area") {
      const first = toX(s.points[0][0]);
      const last = toX(s.points.at(-1)[0]);
      add(marks, "path", { d: `M${first},${toY(0)}L${path}L${last},${toY(0)}Z`, fill: s.color, opacity: 0.25 });
    } else {
      for (const [px, py] of s.points) drawMark(marks, s.kind, toX(px), toY(py), s.color, s.size);
    }
  }

  for (const note of options.notes ?? []) {
    const top = toY(note.y) + (note.below ? note.gap ?? 26 : -14 - 19 * (note.lines.length - 1));
    note.lines.forEach((line, i) => add(svg, "text", {
      x: toX(note.x) + (note.dx ?? 0), y: top + 19 * i,
      "text-anchor": note.anchor ?? "middle", class: "note",
    }, line));
  }

  addHover(container, svg, options, { toX, toY, bottom, right, width });
}

function addHover(container, svg, options, { toX, toY, bottom, right, width }) {
  const readable = options.series.filter((s) => s.kind !== "area" && s.hover !== false && s.points.length);
  if (!readable.length || !options.describeX) return;

  const { min, max } = options.x;
  const layer = add(svg, "g", { visibility: "hidden", "pointer-events": "none" });
  const tip = document.createElement("div");
  tip.className = "tip";
  tip.hidden = true;
  container.append(tip);
  const hide = () => {
    tip.hidden = true;
    layer.setAttribute("visibility", "hidden");
  };

  svg.addEventListener("pointermove", (event) => {
    const box = svg.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    const target = min + ((px - MARGIN.left) / (right - MARGIN.left)) * (max - min);
    if (target < min || target > max) return hide();

    // Snap to the nearest point, then list every series that has one there.
    let nearest = Infinity;
    for (const s of readable) {
      for (const [x] of s.points) if (Math.abs(x - target) < Math.abs(nearest - target)) nearest = x;
    }
    const hits = readable.flatMap((s) => {
      const point = s.points.find(([x]) => x === nearest);
      return point ? [[s, point[1]]] : [];
    });

    layer.replaceChildren();
    layer.setAttribute("visibility", "visible");
    add(layer, "line", { x1: toX(nearest), x2: toX(nearest), y1: MARGIN.top, y2: bottom, class: "crosshair" });
    for (const [s, y] of hits) {
      add(layer, "circle", { cx: toX(nearest), cy: toY(y), r: 6, fill: s.color, stroke: "white", "stroke-width": 2 });
    }

    const title = document.createElement("strong");
    title.textContent = options.describeX(nearest);
    const lines = hits.map(([s, y]) => {
      const line = document.createElement("div");
      line.textContent = `${s.name}: ${options.describeY(y)}`;
      return line;
    });
    tip.replaceChildren(title, ...lines);
    tip.hidden = false;
    const at = (toX(nearest) / width) * box.width;
    tip.style.left = `${at > box.width / 2 ? at - tip.offsetWidth - 12 : at + 12}px`;
    tip.style.top = `${box.top - container.getBoundingClientRect().top + 16}px`;
  });
  svg.addEventListener("pointerleave", hide);
}
