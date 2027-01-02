import {drawParallel, nodeOrder} from "./parallel.js";
import {formatTimestamp, labelsOverlap} from "./interval.js";
import {aggregate, partition} from "./snapshots.js";
import {bindBackward} from "./backward.js";

const el = id => document.getElementById(id);
const initialTitle = el("view_title").textContent;
const svg = el("network");
const layer = el("network_layer");
const bars = el("bins");
const jump = el("jump");
let series, selected, zoom;
let timeFormat = "raw";

export function setGraphFormat(format) {
    timeFormat = format;
    drawTimeline();
}

const finder = el("node_finder");
const query = el("find_id");
const backward = el("static_backward");

function setFinderMode(parallel) {
    finder.setAttribute("aria-label", parallel ? "Find event" : "Node Finder");
    finder.querySelector("button").textContent = parallel ? "Find event" : "Find node";
}

function clearMatches() {
    layer.querySelectorAll(".match_dot").forEach(dot => dot.remove());
    el("viewport").querySelectorAll(".find_match").forEach(node => node.classList.remove("find_match"));
}

const resetHighlights = el("reset_highlights");
resetHighlights.onclick = () => resetFinder(true);

export function resetFinder(enabled) {
    if (!backward.hidden) backward.reset();
    resetHighlights.disabled = !enabled;
    for (const node of el("display").querySelectorAll("circle.selected")) {
        node.classList.remove("selected");
        node.setAttribute("r", "3");
        node.setAttribute("fill", "black");
    }
    document.querySelectorAll(".path-selection").forEach(tooltip => tooltip.remove());
    clearMatches();
    finder.reset();
    for (const control of finder.elements) control.disabled = !enabled;
}

function highlightMatches(id) {
    const view = series ? layer : el("display");
    const matches = view.querySelectorAll(`[data-node-id="${id}"]`);
    for (const node of matches) node.classList.add("find_match");
    if (series?.order) {
        const transform = d3.zoomTransform(svg);
        d3.select(layer).selectAll(".match_dot").data(d3.selectAll(matches).data())
            .join("circle").attr("class", "match_dot").attr("r", 3)
            .attr("cx", n => n.x).attr("cy", n => transform.applyY(n.y));
        d3.select(layer).selectAll(".edge").classed("find_match", edge =>
            String(edge.source.id) === id || String(edge.target.id) === id);
    }
    return matches;
}

query.oninput = clearMatches;
finder.onsubmit = event => {
    event.preventDefault();
    clearMatches();
    const id = String(Number(query.value));
    const matches = highlightMatches(id);
    if (!matches.length) {
        const where = series?.static ? "this graph" : series ? "this time interval" : "this path";
        el("missing_message").textContent = `Node ${id} is not in ${where}.`;
        el("not_found").showModal();
        return;
    }
    if (series) {
        const box = matches[0].getBoundingClientRect();
        const bounds = svg.getBoundingClientRect();
        if (box.left < bounds.left || box.right > bounds.right ||
            box.top < bounds.top || box.bottom > bounds.bottom) {
            const node = d3.select(matches[0]).datum();
            d3.select(svg).call(zoom.translateTo, node.x, node.y);
        }
    }
};

export function updateStaticRange(start, end) {
    for (const [key, timestamp] of [["start", start], ["end", end]]) {
        el("static_" + key).textContent = timestamp;
        el(key + "_utc").textContent = formatTimestamp(timestamp, "second") + " UTC";
    }
}

function setStaticView(active) {
    el("static_range").hidden = !active;
    bars.hidden = el("axis").hidden = active;
    if (active) {
        el("navigation").hidden = true;
        el("period").textContent = "Time Range";
    }
}

export function clearView(path = false) {
    setStaticView(false);
    setFinderMode(false);
    resetFinder(false);
    backward.hidden = true;
    series = null;
    svg.classList.remove("parallel");
    el("time_panel").classList.remove("parallel");
    layer.replaceChildren();
    bars.replaceChildren();
    el("axis").replaceChildren();
    el("period").textContent = el("view_stats").textContent = "";
    el("zoom_tools").hidden = el("navigation").hidden = true;
    el("background").style.display = path ? "block" : "none";
    svg.style.display = path ? "none" : "block";
    el("view_title").textContent = path ? "Path" : initialTitle;
    el("empty_view").hidden = path;
    el("empty_view").textContent = "Select a dataset and click Visualize.";
}

function prepareGraph(method) {
    const parallel = method === "timeline";
    setFinderMode(parallel);
    svg.classList.toggle("parallel", parallel);
    el("time_panel").classList.toggle("parallel", parallel);
    d3.select(svg).on(".zoom", null).property("__zoom", d3.zoomIdentity);
    layer.removeAttribute("transform");
    resetFinder(true);
    backward.hidden = true;
    setStaticView(method === "static");
    svg.style.display = "block";
    el("background").style.display = "none";
}

function highlightStaticPath(id) {
    // Use the API's destination path, including destinations hidden as prefixes.
    // Following incoming edges in the merged graph could mix unrelated paths.
    const path = id === null ? [] : series.paths[id];
    if (id !== null && !path?.length) return false;
    const nodes = new Set();
    const edges = new Set();
    for (const [from, to] of path) {
        nodes.add(from);
        nodes.add(to);
        edges.add(from + ":" + to);
    }
    const root = d3.select(layer);
    root.selectAll(".node").classed("backward", node => nodes.has(node.id));
    root.selectAll(".edge").classed("backward", ({source, target, reciprocal}) =>
        edges.has(source.id + ":" + target.id) ||
        (reciprocal && edges.has(target.id + ":" + source.id)));
    return true;
}

export function showStaticPaths(events, data, paths, source, type, start, end) {
    prepareGraph("static");
    series = {static: true, attributes: data.attributes, source, paths};
    backward.hidden = false;
    bindBackward(backward, source, data.nodes, highlightStaticPath);
    updateStaticRange(start, end);
    el("view_title").textContent = type === "foremost" ? "Static / Foremost Path" : "Static / Shortest Path";
    renderForce(events);
    if (!events.length) el("empty_view").textContent = "No reachable destinations in this time range.";
}

export function showGraph(data, name, start, end, unit, step, format = "raw", method = "animation", ordering = "id") {
    const {events, attributes} = data;
    const parallel = method === "timeline";
    prepareGraph(method);
    timeFormat = format;
    if (method === "static") {
        series = {static: true, attributes};
        updateStaticRange(start, end);
        el("view_title").textContent = name + " / Static";
        renderForce(events.filter(([, , t]) => t >= start && t <= end), nodeOrder(data));
        return;
    }
    series = partition(events, start, end, unit, step);
    series.attributes = attributes;
    if (parallel) series.order = nodeOrder(data, ordering, series.bins);
    el("view_title").textContent = name + (parallel ? " / Timeline" : " / Animation");
    const target = parallel ? "page" : "interval";
    el("previous").setAttribute("aria-label", "Previous " + target);
    el("next").setAttribute("aria-label", "Next " + target);
    jump.setAttribute("aria-label", target + " number");
    select(0);
}

function period(i, end = i + 1) {
    return formatTimestamp(series.time(i), timeFormat) + " – " +
        formatTimestamp(series.time(end), timeFormat) + (timeFormat === "raw" ? "" : " UTC");
}

function drawTimeline() {
    if (!series || series.static) return;

    const capacity = Math.max(1, Math.floor(bars.clientWidth / (series.order ? 72 : 42)));
    const pageStart = Math.floor(selected / capacity) * capacity;
    const end = Math.min(pageStart + capacity, series.size);
    const parallel = Boolean(series.order);
    const current = parallel ? Math.floor(selected / capacity) : selected;
    const total = parallel ? Math.ceil(series.size / capacity) : series.size;
    series.pageSize = parallel ? capacity : 1;
    el("period").textContent = parallel ? period(pageStart, end) : period(selected);
    el("navigation").hidden = parallel && total === 1;
    el("total").textContent = "/ " + total.toLocaleString() + (parallel ? " pages" : "");
    jump.max = total;
    jump.value = current + 1;
    el("previous").disabled = current === 0;
    el("next").disabled = current === total - 1;
    const span = end - pageStart;
    const axis = el("axis");
    function tick(i, position) {
        const label = document.createElement("span");
        label.textContent = formatTimestamp(series.time(i), timeFormat);
        label.style.left = position + "%";
        return label;
    }
    axis.classList.remove("selected_range");
    axis.replaceChildren(...Array.from({length: span + 1}, (_, j) =>
        tick(pageStart + j, j / span * 100)));
    const crowded = labelsOverlap(axis.children);
    const inspect = parallel && crowded;
    if (inspect) {
        axis.replaceChildren(tick(pageStart, 0), tick(end, 100));
    } else if (!parallel && (series.size > capacity || crowded)) {
        el("period").textContent = timeFormat === "raw" ? "Selected interval" : "Selected interval (UTC)";
        axis.classList.add("selected_range");
        axis.replaceChildren(tick(selected, 0), tick(selected + 1, 100));
    }

    if (!inspect || !(series.inspected >= pageStart && series.inspected < end)) {
        series.inspected = null;
    }
    function showInterval(i) {
        series.inspected = i;
        const start = formatTimestamp(series.time(i), timeFormat);
        const finish = formatTimestamp(series.time(i + 1), timeFormat);
        el("period").textContent = `Start: ${start} · End: ${finish}` + (timeFormat === "raw" ? "" : " UTC");
        buttons.forEach((button, j) => button.setAttribute("aria-pressed", String(pageStart + j === i)));
    }
    const buttons = [];
    let peak = 1;
    for (let i = pageStart; i < end; i++) {
        const count = series.bins.get(i)?.length ?? 0;
        peak = Math.max(peak, count);
        const button = document.createElement(parallel && !inspect ? "div" : "button");
        button.title = period(i) + " · " + count + " events";
        button.setAttribute("aria-label", "Interval " + (i + 1) + ": " + button.title);
        if (inspect) {
            button.setAttribute("aria-pressed", "false");
            button.onclick = () => showInterval(i);
        } else if (!parallel) {
            button.setAttribute("aria-pressed", String(i === selected));
            button.onclick = () => select(i);
        }
        button.dataset.count = count;
        const bar = document.createElement("span");
        bar.textContent = count.toLocaleString();
        button.append(bar);
        buttons.push(button);
    }
    for (const button of buttons) {
        button.style.setProperty("--height-ratio", button.dataset.count / peak);
    }
    bars.replaceChildren(...buttons);
    if (series.inspected !== null) showInterval(series.inspected);
    return {first: pageStart, end};
}

function select(i) {
    if (!series || !Number.isInteger(i) || i < 0 || i >= series.size) return;
    const match = series.order && layer.querySelector("[data-node-id].find_match")?.dataset.nodeId;
    if (!match) resetFinder(true);
    selected = i;


    const keyboard = bars.contains(document.activeElement);
    const page = drawTimeline();
    if (keyboard && !series.order) bars.querySelector('[aria-pressed="true"]').focus();
    if (series.order) {
        renderParallel(page);
        if (match) highlightMatches(match);
        return;
    }
    renderForce(series.bins.get(i) ?? []);
}

function renderForce(events, nodeIds) {
    const {nodes, links} = aggregate(events, nodeIds);
    el("view_stats").textContent = nodes.length + " nodes · " + links.length + " edges · " + events.length + " events";
    layer.replaceChildren();
    el("empty_view").hidden = nodes.length > 0;
    el("empty_view").textContent = "No events in this interval.";
    el("zoom_tools").hidden = !nodes.length;
    if (nodes.length) layout(nodes, links);
}

function navigate(offset = 0) {
    const current = Math.floor(selected / series.pageSize);
    const index = offset ? current + offset : jump.valueAsNumber - 1;
    if (Number.isInteger(index) && index >= 0 && index < Number(jump.max)) {
        select(index * series.pageSize);
    } else {
        jump.value = current + 1;
    }
}
el("previous").onclick = () => navigate(-1);
el("next").onclick = () => navigate(1);
jump.onchange = () => navigate();

function nodeRadius(node) {
    return node.id === series.source ? 20 : 14;
}

function edgePath({source: a, target: b}) {
    if (a === b) return `M${a.x-9},${a.y-10}c-32,-42 50,-42 18,0`;
    const dx = b.x - a.x, dy = b.y - a.y;
    const f = (nodeRadius(b) + 1) / Math.max(1, Math.hypot(dx, dy));
    return `M${a.x},${a.y}L${b.x-dx*f},${b.y-dy*f}`;
}

function edgeLabel(edge) {
    return [edge.source.id, edge.target.id].join(edge.reciprocal ? " ↔ " : " → ");
}

function showNode(node) {
    showNodeDetails(node.id, series.attributes);
}

export function showNodeDetails(id, nodeAttributes, arrival = "") {
    el("path_arrival").hidden = !arrival;
    el("path_arrival").textContent = arrival;
    el("node_id").textContent = id;
    const attributes = nodeAttributes?.get(id) ?? [];
    const body = el("node_values");
    body.replaceChildren();
    el("node_attributes").hidden = !attributes.length;
    for (const [name, value] of attributes) {
        const row = body.insertRow();
        row.insertCell().textContent = name;
        row.insertCell().textContent = value;
    }
    el("node_dialog").showModal();
    el("node_dialog").scrollTop = 0;
}

function showEdge(edge) {
    el("edge_heading").textContent = "Edge " + edgeLabel(edge);
    el("edge_count").textContent = "Edge events: " + edge.events.length.toLocaleString();
    const body = el("edge_events");
    body.replaceChildren();
    for (const [source, target, timestamp] of [...edge.events].sort((a,b) => a[2] - b[2])) {
        const row = body.insertRow();
        row.insertCell().textContent = source + " → " + target;
        row.insertCell().textContent = timestamp;
    }
    el("edge_dialog").showModal();
    el("edge_dialog").scrollTop = 0;
}

function enableDetails(selection, show) {
    selection.attr("tabindex", 0).attr("role", "button").attr("aria-haspopup", "dialog")
        .on("click", show)
        .on("keydown", item => {
            if (d3.event.key === "Enter" || d3.event.key === " ") {
                d3.event.preventDefault();
                show(item);
            }
        });
}

function renderParallel(page) {
    el("empty_view").hidden = true;
    el("zoom_tools").hidden = false;
    const {position, stats} = drawParallel({
        svg, layer, bars, series, ...page,
        onEdge: selection => enableDetails(selection, showEdge),
        onNode: selection => enableDetails(selection, showNode)
    });
    el("view_stats").textContent = stats;
    zoom = d3.zoom().scaleExtent([1, 30])
        .translateExtent([[0, 0], [svg.clientWidth, svg.clientHeight]])
        .on("zoom", () => position(d3.event.transform));
    d3.select(svg).call(zoom);
    position(d3.zoomTransform(svg));
}

function layout(nodes, links) {
    // Settle synchronously so a time selection never starts playback.
    d3.forceSimulation(nodes)
        .force("link", d3.forceLink(links).id(n => n.id).distance(87))
        .force("charge", d3.forceManyBody().strength(-270))
        .force("x", d3.forceX(0).strength(.055))
        .force("y", d3.forceY(0).strength(.095))
        .force("collision", d3.forceCollide(23))
        .stop().tick(220);

    const root = d3.select(layer);
    const edges = root.selectAll(".edge").data(links).enter().append("g")
        .attr("class", "edge")
        .attr("aria-label", e => `${edgeLabel(e)} · ${e.events.length} events`)
        .call(enableDetails, showEdge);
    edges.append("path").attr("class", "edge_line")
        .attr("marker-end", e => e.reciprocal ? null : "url(#arrow)");
    edges.append("path").attr("class", "edge_hit");
    const groups = root.selectAll(".node").data(nodes).enter().append("g").attr("class","node")
        .attr("aria-label", n => "Node " + n.id).call(enableDetails, showNode);
    groups.append("circle").attr("r", nodeRadius).attr("data-node-id", n => n.id)
        .classed("path_source", n => n.id === series.source);
    groups.append("text").attr("dy","0.35em").text(n => n.id);
    function position() {
        edges.selectAll("path").attr("d",edgePath);
        groups.attr("transform", n => `translate(${n.x},${n.y})`);
    }
    position();
    // Drag in graph coordinates, preserving the settled layout on release.
    const drag = d3.drag().clickDistance(3).on("start", item => {
        const moved = item.source ? new Set([item.source, item.target]) : [item];
        const originals = Array.from(moved, node => ({node, x: node.x, y: node.y}));
        const origin = {x: d3.event.x, y: d3.event.y};
        function offset(dx, dy) {
            for (const {node, x, y} of originals) {
                node.x = x + dx;
                node.y = y + dy;
            }
            position();
        }
        d3.event.on("drag", () => offset(d3.event.x - origin.x, d3.event.y - origin.y))
            .on("end", () => offset(0, 0));
    });
    groups.call(drag);
    edges.call(drag);
    zoom = d3.zoom().scaleExtent([.02, 10]).on("zoom", () => root.attr("transform", d3.event.transform));
    d3.select(svg).call(zoom);
    fitGraph();
}

function fitGraph() {
    if (!series || !layer.childElementCount) return;
    if (series.order) {
        d3.select(svg).call(zoom.transform, d3.zoomIdentity);
        return;
    }
    const box = layer.getBBox();
    const w = svg.clientWidth, h = svg.clientHeight;
    const k = Math.min(1.6, w/(box.width+60), h/(box.height+60));
    const fit = d3.zoomIdentity.translate(w/2,h/2).scale(k).translate(-box.x-box.width/2,-box.y-box.height/2);
    d3.select(svg).call(zoom.transform, fit);
}
el("zoom_fit").onclick = fitGraph;
el("zoom_in").onclick = () => d3.select(svg).call(zoom.scaleBy,1.25);
el("zoom_out").onclick = () => d3.select(svg).call(zoom.scaleBy,.8);
new ResizeObserver(() => {
    const page = drawTimeline();
    if (series?.order) {
        const match = layer.querySelector("[data-node-id].find_match")?.dataset.nodeId;
        renderParallel(page);
        if (match) highlightMatches(match);
    }
    fitGraph();
}).observe(svg);
