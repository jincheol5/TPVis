import {backwardStates, bindBackward} from "./backward.js";
import {treeNodeRadius} from "./path_tree.js?v=26";
import {formatTimestamp} from "./interval.js?v=3";
import {showNodeDetails} from "./graph_view.js?v=12";

const el = id => document.getElementById(id);
const panel = el("path_tree");
const scroll = el("tree_scroll");
const space = el("tree_space");
const plot = el("tree_plot");
const axis = el("tree_axis");
const scene = el("tree_scene");
let view;

function svg(tag, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
}

function drawNode(node, x, y, radius) {
    const role = !node.parent ? "source" : node.leaf ? "leaf" : "intermediate";
    const time = formatTimestamp(node.time, "second") + " UTC (" + node.time + ")";
    const label = "Node " + node.id + " · " + time;
    const group = svg("g", {class: "tree_node " + role, transform: `translate(${x} ${y})`,
        role: "button", tabindex: 0, "aria-label": label, "data-node-id": node.id});
    const title = svg("title", {});
    title.textContent = label;
    if (view.marked.has(node)) {
        group.classList.add("backward");
        // Keep small highlighted circles clickable even at overview scale.
        const hit = Math.max(radius, Math.min(16, view.dx / 2));
        group.append(svg("rect", {x: -hit, y: -hit, width: hit * 2, height: hit * 2,
            fill: "transparent", stroke: "none"}));
    }
    group.setAttribute("stroke-width", Math.min(1.3, radius / 3));
    group.append(title, svg("circle", {r: radius}));
    if (radius >= 10) {
        const text = svg("text", {dy: "0.35em", "font-size": Math.min(12, radius * 2.6 / String(node.id).length)});
        text.textContent = node.id;
        group.append(text);
    }
    group.onclick = () => showNodeDetails(node.id, view.attributes, node.parent ? "Interval end: " + time : "");
    group.onkeydown = event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            group.onclick();
        }
    };
    return group;
}

function selectTime(index) {
    view.selected = view.selected === index ? null : index;
    for (const tick of axis.children) {
        tick.setAttribute("aria-pressed", String(Number(tick.dataset.index) === view.selected));
    }
    for (const guide of scene.querySelectorAll(".tree_guides [data-index]")) {
        guide.classList.toggle("selected", Number(guide.dataset.index) === view.selected);
    }
    updateTimeReadout();
}

function updateTimeReadout() {
    const output = el("tree_time");
    output.hidden = view.selected === null && !view.crowded;
    output.textContent = view.selected === null ? "Select a time axis" :
        formatTimestamp(view.boundaries[view.selected], view.format);
}

function drawTick(index, x) {
    const time = view.boundaries[index];
    const tick = document.createElement("button");
    tick.type = "button";
    tick.dataset.index = index;
    tick.style.left = x + "px";
    tick.style.width = Math.min(44, view.dx * view.guideStep) + "px";
    const label = document.createElement("span");
    label.textContent = formatTimestamp(time, view.format).replace(" ", "\n");
    tick.append(label);
    tick.title = formatTimestamp(time, "second") + " UTC (" + time + ")";
    tick.setAttribute("aria-label", tick.title);
    tick.setAttribute("aria-pressed", String(view.selected === index));
    tick.onclick = () => selectTime(index);
    return tick;
}

// Render only the visible window. The same horizontal offset drives both SVG
// columns and timeline ticks, including the final partial interval.
function paint() {
    if (!view) return;
    const {columns, boundaries, dx, dy, top, pad, zoom} = view;
    const {clientWidth: w, clientHeight: h, scrollLeft: left, scrollTop: up} = scroll;
    const radius = Math.min(15 * Math.min(zoom, 1.6), dx * 0.38);
    const guideStep = Math.max(1, Math.ceil(5 / dx));
    view.guideStep = guideStep;
    const guides = svg("g", {class: "tree_guides"});
    const links = svg("g", {class: "tree_links"});
    const highlighted = svg("g", {class: "tree_links backward"});
    const nodes = svg("g", {});
    const markedNodes = svg("g", {});
    const ticks = document.createDocumentFragment();
    const first = Math.max(0, Math.floor((left - pad) / dx));
    const end = boundaries.length - 1;
    const last = Math.min(end, Math.ceil((left + w - pad) / dx));
    for (let i = first; i <= last; i++) {
        const x = pad + i * dx - left;
        if (i === end || i % guideStep === 0) {
            const line = svg("line", {x1: x, x2: x, y1: 0, y2: h, "data-index": i});
            line.classList.toggle("selected", i === view.selected);
            const hit = svg("path", {d: `M${x},0V${h}`, class: "hit",
                "stroke-width": Math.min(18, dx * guideStep)});
            hit.onclick = () => selectTime(i);
            guides.append(line, hit);
            ticks.append(drawTick(i, x));
        }
        const column = columns[i];
        if (!column || !view.leaves) continue;
        for (const [index, node] of column.entries()) {
            const y = top + node.row * dy - up;
            if (node.parent) {
                const py = top + node.parent.row * dy - up;
                if (Math.max(y, py) >= 0 && Math.min(y, py) <= h) {
                    const mid = x - dx / 2;
                    const layer = view.marked.has(node) ? highlighted : links;
                    layer.append(svg("path", {
                        d: `M${x-dx},${py} C${mid},${py} ${mid},${y} ${x},${y}`,
                        class: node.id === node.parent.id ? "waiting" : "move"
                    }));
                }
            }
            const marked = view.marked.has(node);
            const r = treeNodeRadius(column, index, dy, radius);
            if (y >= -r && y <= h + r) {
                const layer = marked ? markedNodes : nodes;
                layer.append(drawNode(node, x, y, r));
            }
        }
    }
    scene.replaceChildren(guides, links, nodes, highlighted, markedNodes);
    axis.replaceChildren(ticks);
    // Compare the actual rendered widths, including the selected time format.
    const labels = [...axis.querySelectorAll("span")];
    const widths = labels.map(label => label.getBoundingClientRect().width);
    view.crowded = guideStep > 1 || widths.some((width, i) =>
        i > 0 && (widths[i - 1] + width) / 2 + 4 > dx);
    if (view.crowded) {
        for (const label of labels) {
            const index = Number(label.parentElement.dataset.index);
            label.hidden = index !== 0 && index !== end;
        }
    }
    updateTimeReadout();
}

function resize() {
    if (!view) return;
    const {boundaries, leaves, zoom} = view;
    const {clientWidth: w, clientHeight: h} = scroll;
    const pad = Math.min(view.labelWidth / 2 + 6, w / 4);
    const dx = Math.max(1, w - 2 * pad) * zoom / (boundaries.length - 1);
    const dy = Math.min(100, Math.max(1, h - 52) / Math.max(1, leaves - 1)) * zoom;
    const span = Math.max(0, leaves - 1) * dy;
    const height = Math.max(h, span + 52);
    const top = (height - span) / 2;
    Object.assign(view, {pad, dx, dy, top});
    space.style.width = (2 * pad + dx * (boundaries.length - 1)) + "px";
    space.style.height = height + "px";
    plot.setAttribute("width", w);
    plot.setAttribute("height", h);
    el("tree_scale").value = Math.round(zoom * 100) + "%";
    el("tree_out").disabled = zoom === 1;
    el("tree_in").disabled = zoom >= view.maxZoom;
    paint();
}

export function hideTree() {
    view = null;
    panel.hidden = axis.hidden = el("tree_time").hidden = true;
    scene.replaceChildren();
    axis.replaceChildren();
    el("period").textContent = "";
}

export function showTree(tree, data, type, format, boundaries) {
    panel.hidden = axis.hidden = false;
    const method = type === "foremost" ? "Foremost" : "Shortest";
    el("tree_summary").textContent = `Path type: ${method} Path`;
    el("tree_empty").hidden = !!tree.leaves;
    const labelWidth = format === "raw"
        ? boundaries.reduce((width, t) => Math.max(width, String(t).length * 8 + 8), 64)
        : 82;
    const maxZoom = Math.max(8, boundaries.length * 100 / scroll.clientWidth, tree.leaves * 44 / scroll.clientHeight);
    view = {...tree, attributes: data.attributes, format, boundaries, labelWidth, zoom: 1, maxZoom,
        selected: null, marked: new Set()};
    bindBackward(el("tree_backward"), tree.root.id, data.nodes, id => {
        view.marked = id === null ? new Set() : backwardStates(tree.columns, id);
        if (view.marked.size && view.zoom !== 1) zoomTo(1);
        else paint();
        return view.marked.size > 0;
    });
    el("period").textContent = (format === "raw" ? "Unix seconds" : "UTC") + " · " + (boundaries.length - 1) + " intervals";
    scroll.scrollTo(0, 0);
    resize();
}

// Button zoom stays over the occupied
// part of the tree even if the last several time columns are empty.
function zoomTo(scale) {
    if (!view) return;
    const {dx, dy, pad, top, columns} = view;
    const x = Math.max(pad, Math.min(scroll.clientWidth / 2, pad + dx * (columns.length - 1) - scroll.scrollLeft));
    const y = scroll.clientHeight / 2;
    const column = (scroll.scrollLeft + x - pad) / dx;
    const row = (scroll.scrollTop + y - top) / dy;
    view.zoom = Math.max(1, Math.min(scale, view.maxZoom));
    resize();
    scroll.scrollTo(view.pad + column * view.dx - x, view.top + row * view.dy - y);
    paint();
}

el("tree_fit").onclick = () => zoomTo(1);
el("tree_in").onclick = () => zoomTo(view.zoom * 1.5);
el("tree_out").onclick = () => zoomTo(view.zoom / 1.5);
new ResizeObserver(resize).observe(scroll);
let frame;
scroll.onscroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(paint);
};

// Capture only after movement, so clicking a node still opens its details.
let drag;
scroll.onpointerdown = event => {
    if (event.button !== 0 || event.pointerType === "touch") return;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, left: scroll.scrollLeft, top: scroll.scrollTop};
};
scroll.onpointermove = event => {
    if (drag?.id !== event.pointerId || !(event.buttons & 1)) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (!scroll.hasPointerCapture(event.pointerId)) {
        if (Math.hypot(x, y) < 5) return;
        scroll.setPointerCapture(event.pointerId);
    }
    scroll.scrollTo(drag.left - x, drag.top - y);
};
scroll.onpointerup = scroll.onpointercancel = () => { drag = null; };
