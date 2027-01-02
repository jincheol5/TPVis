import {clearView, updateStaticRange, showGraph, showStaticPaths, setGraphFormat} from "./graph_view.js?v=12";
import {staticPathEvents} from "./sequence_filter.js?v=2";
import {intervalSeconds, intervalLimit, formatTimestamp, parseRangeTime, rangeFormats} from "./interval.js?v=3";
import {layoutPathTree, treeBoundaries} from "./path_tree.js?v=26";
import {showTree, hideTree} from "./tree_view.js?v=28";
import {showSequence} from "./sequence.js?v=29";
import {fetchGraph, fetchPaths, fetchAggregatedPaths} from "./api.js?v=25";

const dashboard=document.getElementById("dashboard");
const toggle=document.getElementById("dashboard_toggle");
toggle.onclick=()=>{
    if (!settings.hidden) {
        setSettingsOpen(false);
        return;
    }
    dashboard.inert=!dashboard.inert;
    updateToggle();
};

function updateToggle() {
    const label = !settings.hidden ? "Collapse settings"
        : dashboard.inert ? "Expand dashboard" : "Collapse dashboard";
    toggle.setAttribute("aria-controls", settings.hidden ? "dashboard" : "settings");
    toggle.setAttribute("aria-expanded",String(!dashboard.inert));
    toggle.setAttribute("aria-label",label);
    toggle.title=label;
    toggle.textContent=dashboard.inert?"›":"‹";
}

const mode = document.getElementById("view_mode");
const graphMethod = document.getElementById("graph_method");
const isStatic = () => (mode.value === "graph" ? graphMethod : pathMethod).value === "static";
const sourceId = document.getElementById("source_id");
const pathMethod = document.getElementById("path_method");
const sequence = document.getElementById("sequence");
const needsInterval = () => mode.value === "path" ? pathMethod.value === "tree" : !isStatic();
const settings = document.getElementById("settings");
const visualize_btn = document.getElementById("visualize");
const settingsToggle = document.getElementById("settings_toggle");
const status = document.getElementById("view_status");
const intervalUnit = document.getElementById("interval_unit");
const intervalCount = document.getElementById("time_interval");

const dataset = document.getElementById("dataset_select");
const up = document.getElementById("interval_up");
const down = document.getElementById("interval_down");
const startTime = document.getElementById("start_time");
const endTime = document.getElementById("end_time");
const parts = document.getElementById("interval_parts");
const splitSteps = document.getElementById("split_steps");
const manualSteps = document.getElementById("manual_steps");
const intervalHint = document.getElementById("interval_hint");

const rangeFormat = document.getElementById("range_format");
const rangeHint = document.getElementById("range_hint");

// Keep exact seconds when switching to a less precise display format.
function displayRange() {
    const state = times[mode.value];
    const format = state.range_format;
    rangeFormat.value = format;
    const raw = format === "raw";
    const pattern = rangeFormats[format];
    rangeHint.textContent = raw ? pattern : pattern + " (UTC)";
    for (const input of [startTime, endTime]) {
        input.type = raw ? "number" : "text";
        const value = state[input.id];
        input.value = Number.isFinite(value) ? formatTimestamp(value, format) : "";
        input.placeholder = pattern;
    }
}

function updateInterval(clamp = true) {
    const {start_time: start, end_time: end} = times[mode.value];
    const bounds = datasetInfo.get(dataset.value);
    for (const [input, value] of [[startTime, start], [endTime, end]]) {
        let error = "";
        if (bounds) {
            if (!Number.isFinite(value)) error = "Expected " + rangeFormats[rangeFormat.value] + ".";
            else if (value < bounds.start || value > bounds.end) error = "Time is outside the dataset range.";
            else if (input === endTime && (needsInterval() ? end <= start : end < start)) {
                error = needsInterval() ? "End time must be after start time." : "End time must be at or after start time.";
            }
        }
        input.setCustomValidity(error);
    }
    if (!needsInterval()) return;
    const unit = intervalUnit.value;
    const split = unit === "split";
    manualSteps.hidden = intervalCount.disabled = parts.required = split;
    splitSteps.hidden = parts.disabled = !split;
    if (!bounds || !startTime.validity.valid || !endTime.validity.valid) {
        intervalHint.textContent = startTime.validationMessage || endTime.validationMessage;
        up.disabled = down.disabled = true;
        return;
    }
    if (split) {
        if (!parts.validity.valid) {
            intervalHint.textContent = "Enter a positive whole number.";
            return;
        }
        const seconds = intervalSeconds(start, end, unit, parts.valueAsNumber);
        const duration = seconds.toLocaleString("en-US", {maximumSignificantDigits: 12});
        intervalHint.textContent = `${duration} seconds per interval\nUnix timestamp: ${start + seconds}`;
        return;
    }
    // A short dataset can still be shown as one partial interval.
    const limit = Math.max(1, intervalLimit(start, unit, bounds.end));
    intervalCount.max = String(limit);
    if (clamp && intervalCount.value !== "") {
        intervalCount.value = Math.max(0, Math.min(limit, Math.trunc(intervalCount.valueAsNumber)));
    }
    const count = intervalCount.valueAsNumber;
    up.disabled = count >= limit;
    down.disabled = !(count > 0);
    if (!intervalCount.validity.valid) {
        intervalHint.textContent = `Enter a whole number from 0 to ${limit}.`;
        return;
    }
    const seconds = intervalSeconds(start, end, unit, count);
    const timestamp = start + seconds;
    const calendar = unit === "month" || unit === "year";
    const anchor = calendar ? " from " + new Date(start * 1000).toISOString().split("T")[0] + " UTC" : "";
    const duration = count.toLocaleString("en-US") + " " + unit + (count === 1 ? "" : "s");
    const summary = unit === "second" ? duration
        : duration + " = " + seconds.toLocaleString("en-US") + " seconds" + anchor;
    intervalHint.textContent = `${summary}\nUnix timestamp: ${timestamp}`;
}

function adjustInterval(direction) {
    intervalCount.value = (intervalCount.valueAsNumber || 0) + direction;
    updateInterval();
}

up.onclick = () => adjustInterval(1);
down.onclick = () => adjustInterval(-1);
intervalCount.onkeydown = event => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        adjustInterval(event.key === "ArrowUp" ? 1 : -1);
    }
};
intervalCount.oninput = () => updateInterval(false);
intervalCount.onchange = () => updateInterval();
rangeFormat.onchange = () => {
    const state = times[mode.value];
    state.range_format = rangeFormat.value;
    displayRange();
    updateInterval();
};
for (const input of [startTime, endTime]) {
    input.oninput = () => {
        const {start, end} = datasetInfo.get(dataset.value);
        const format = rangeFormat.value;
        const isEnd = input === endTime;
        let value = parseRangeTime(input.value, format, isEnd);
        // The first and last calendar periods may only partially overlap the dataset.
        if (format !== "raw" && input.value === formatTimestamp(isEnd ? end : start, format)) {
            value = isEnd ? end : start;
        }
        times[mode.value][input.id] = value;
        updateInterval(false);
    };
    input.onchange = () => updateInterval();
}
parts.oninput = () => updateInterval();
intervalUnit.onchange = () => {
    if (intervalUnit.value !== "split") parts.value = "";
    updateInterval();
};

const timeInputs = ["time_interval", "interval_unit", "interval_parts", "timeline_format"].map(id => document.getElementById(id));
const timelineFormat = document.getElementById("timeline_format");
const times = {
    graph: {range_format: "raw", time_interval: "1", interval_unit: "year", timeline_format: "raw"},
    path: {range_format: "raw", time_interval: "1", interval_unit: "split", interval_parts: "10", timeline_format: "second"}
};
timelineFormat.onchange = () => {
    if (mode.value === "graph") setGraphFormat(timelineFormat.value);
};
let currentMode = mode.value;
intervalUnit.value = times[currentMode].interval_unit ?? "day";

function summarizeGraph({nodes, events}) {
    const edges = new Set();
    let loops = 0;
    let start = Infinity, end = -Infinity;
    for (const [source, target, timestamp] of events) {
        start = Math.min(start, timestamp);
        end = Math.max(end, timestamp);
        edges.add(source + ":" + target);
        if (source === target) loops++;
    }
    return {
        nodes: nodes.length,
        events: events.length,
        edges: edges.size,
        loops,
        start, end
    };
}

const graphData = new Map();
const datasetInfo = new Map();
let selectionQueue = Promise.resolve();
let selectionVersion = 0;

async function loadDataset(name, version) {
    if (version !== selectionVersion) return;
    try {
        const graph = await fetchGraph(name);
        if (version !== selectionVersion) return;
        graphData.set(dataset.value, graph);
        datasetInfo.set(dataset.value, summarizeGraph(graph));
        resetTimeRange();
    } catch (error) {
        if (version !== selectionVersion) return;
        dataset.value = "";
        resetTimeRange();
        status.textContent = error.message;
    }
}

function updateActionButtons() {
    const ready = graphData.has(dataset.value);
    settingsToggle.disabled = !ready;
    visualize_btn.disabled = !ready;
}

function resetTimeRange() {
    document.getElementById("range_slider").inert = false;
    hideTree();
    sequence.hidden = true;
    clearView();
    status.textContent = "";
    updateActionButtons();
    if (!dataset.value && !settings.hidden) setSettingsOpen(false);
    const info = datasetInfo.get(dataset.value);
    sourceId.max = info?.nodes ?? "";
    sourceId.value = "1";
    const {start, end} = info ?? {start: "", end: ""};
    for (const key of ["nodes", "events", "edges", "loops", "start", "end"]) {
        const value = info?.[key] ?? 0;
        const field = document.getElementById("info_" + key);
        if (key === "start" || key === "end") {
            field.textContent = info ? formatTimestamp(value, "second") + " UTC" : "—";
            if (info) {
                const raw = document.createElement("small");
                raw.textContent = "Raw: " + value;
                field.append(raw);
            }
        } else field.textContent = value.toLocaleString("en-US");
    }
    for (const state of Object.values(times)) {
        state.start_time = start;
        state.end_time = end;
    }
    startTime.required = endTime.required = Boolean(info);
    displayRange();
    updateInterval();
}

dataset.value = "";
dataset.addEventListener("change", () => {
    const name = dataset.value;
    const version = ++selectionVersion;
    if (!name) {
        resetTimeRange();
        return;
    }
    graphData.delete(name);
    datasetInfo.delete(name);
    if (!settings.hidden) setSettingsOpen(false);
    resetTimeRange();
    status.textContent = "Loading dataset…";
    selectionQueue = selectionQueue.then(() => loadDataset(name, version));
});
resetTimeRange();

function updateMethodFields() {
    document.getElementById("interval_field").hidden = !needsInterval();
    document.querySelector('label[for="timeline_format"]').textContent =
        mode.value === "path" ? "Time Format" : "Timeline Format";
    document.getElementById("format_field").hidden = isStatic();
    document.getElementById("ordering_field").hidden =
        mode.value !== "graph" || graphMethod.value !== "timeline";
}
graphMethod.onchange = pathMethod.onchange = () => {
    status.textContent = "";
    updateMethodFields();
    updateInterval();
};

function updateMode() {
    updateMethodFields();
    for (const input of timeInputs) {
        times[currentMode][input.id] = input.value;
        input.value = times[mode.value][input.id] ?? (input === intervalUnit ? "day" : "");
    }
    displayRange();
    updateInterval();
    currentMode = mode.value;
    const graph = currentMode === "graph";
    document.getElementById("settings_title").textContent = graph ? "Graph Settings" : "Path Settings";
    document.getElementById("graph_settings").hidden = !graph;
    document.getElementById("path_settings").hidden = graph;
    document.getElementById("source_field").hidden = graph;
    status.textContent = "";
}

function setSettingsOpen(open) {
    settings.hidden = !open;
    updateToggle();
    settingsToggle.setAttribute("aria-expanded", String(open));
    if (open) settings.querySelector(".ui.form:not([hidden]) select").focus();
    else if (settings.contains(document.activeElement)) settingsToggle.focus();
}

updateMode();
mode.onchange = updateMode;
settingsToggle.onclick = () => setSettingsOpen(settings.hidden);
document.getElementById("settings_close").onclick = () => setSettingsOpen(false);
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !settings.hidden && !document.querySelector("dialog[open]")) {
        setSettingsOpen(false);
    }
});

function configureRangeSlider(bounds, owner, apply) {
    const state = times[owner];
    const version = selectionVersion;
    const slider = document.getElementById("range_slider");
    const left = document.getElementById("range_start");
    const right = document.getElementById("range_end");
    const span = bounds.end - bounds.start;
    let start = state.start_time, end = state.end_time;
    function paint() {
        const offset = input => (input.valueAsNumber - bounds.start) / (span || 1) * 100 + "%";
        slider.style.setProperty("--from", offset(left));
        slider.style.setProperty("--to", offset(right));
    }
    for (const input of [left, right]) {
        input.disabled = span === 0;
        input.min = bounds.start;
        input.max = bounds.end;
        input.value = input === left ? start : end;
        input.oninput = () => {
            if (input === left) left.value = Math.min(left.valueAsNumber, right.valueAsNumber);
            else right.value = Math.max(right.valueAsNumber, left.valueAsNumber);
            paint();
            updateStaticRange(left.valueAsNumber, right.valueAsNumber);
        };
        input.onchange = async () => {
            const from = left.valueAsNumber, to = right.valueAsNumber;
            left.disabled = right.disabled = visualize_btn.disabled = true;
            status.textContent = owner === "path" ? "Loading paths…" : "";
            try {
                await apply(from, to);
                if (version !== selectionVersion) return;
                start = state.start_time = from;
                end = state.end_time = to;
                if (mode.value === owner) {
                    displayRange();
                    updateInterval();
                }
                status.textContent = "";
            } catch (error) {
                if (version !== selectionVersion) return;
                left.value = start;
                right.value = end;
                paint();
                updateStaticRange(start, end);
                status.textContent = error.message;
            } finally {
                if (version === selectionVersion) {
                    left.disabled = right.disabled = span === 0;
                    updateActionButtons();
                }
            }
        };
    }
    paint();
}

function validateSource() {
    if (sourceId.validity.valid && graphData.get(dataset.value)?.nodes.includes(sourceId.valueAsNumber)) {
        return true;
    }
    setSettingsOpen(true);
    sourceId.focus();
    const dialog = document.getElementById("not_found");
    const title = document.getElementById("missing_title");
    const originalTitle = title.textContent;
    title.textContent = "Invalid node ID";
    document.getElementById("missing_message").textContent =
        `Enter a valid Source ID. Choose a whole number from 1 to ${sourceId.max}.`;
    dialog.addEventListener("close", () => {
        title.textContent = originalTitle;
        sourceId.focus();
        sourceId.select();
    }, {once: true});
    dialog.showModal();
    return false;
}

sourceId.onkeydown = event => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    validateSource();
};

visualize_btn.onclick = async () => {
    status.textContent = "";

    if (!dataset.value) {
        status.textContent = "Select a dataset first.";
        return;
    }
    const inputs = [startTime, endTime];
    if (needsInterval()) inputs.push(parts, intervalCount);
    if (mode.value === "path" && !validateSource()) return;
    const invalid = inputs.find(input => !input.checkValidity());
    if (invalid) {
        setSettingsOpen(true);
        invalid.reportValidity();
        return;
    }
    if (mode.value === "graph") {
        const {start_time: start, end_time: end} = times.graph;
        const method = graphMethod.value;
        const step = parts.required ? parts.valueAsNumber : intervalCount.valueAsNumber;
        if (!isStatic() && (!(end > start) || !Number.isSafeInteger(step) || step < 1)) {
            setSettingsOpen(true);
            status.textContent = "Choose a positive interval and an end time after the start.";
            return;
        }
        if (!window.d3 || !graphData.has(dataset.value)) {
            status.textContent = "Unable to load D3 or the event data.";
            return;
        }
        setSettingsOpen(false);
        hideTree();
        sequence.hidden = true;
        const data = graphData.get(dataset.value);
        const name = dataset.selectedOptions[0].text;
        const unit = intervalUnit.value;
        const ordering = document.getElementById("node_ordering").value;
        const format = timelineFormat.value;
        const render = (start, end) => showGraph(data, name, start, end, unit, step, format, method, ordering);
        if (method === "static") {
            configureRangeSlider(datasetInfo.get(dataset.value), "graph", render);
        }
        render(start, end);
        return;
    }
    const type = document.getElementById("path_type").value;
    const {start_time, end_time} = times.path;
    const method = pathMethod.value;
    if (method === "static" && !window.d3) {
        status.textContent = "Unable to load D3.";
        return;
    }
    const source = sourceId.valueAsNumber;
    const data = graphData.get(dataset.value);
    const format = timelineFormat.value;
    const version = selectionVersion;
    let seconds, boundaries;
    if (method === "tree") {
        const step = parts.required ? parts.valueAsNumber : intervalCount.valueAsNumber;
        seconds = intervalSeconds(start_time, end_time, intervalUnit.value, step);
        if (!Number.isSafeInteger(step) || step <= 0 || !Number.isFinite(seconds) || seconds <= 0) {
            setSettingsOpen(true);
            status.textContent = "Choose a positive interval.";
            return;
        }
        // Each waiting interval is an explicit API edge and a column in the scroll area.
        if ((end_time - start_time) / seconds > 100000) {
            setSettingsOpen(true);
            status.textContent = "Too many time columns. Increase the interval or narrow the time range.";
            return;
        }
        boundaries = treeBoundaries(start_time, end_time, seconds, parts.required ? step : null);
    }
    // Prevent the previous static view from starting a competing range request.
    const slider = document.getElementById("range_slider");
    slider.inert = true;
    visualize_btn.disabled = true;
    status.textContent = "Loading paths…";
    try {
        const result = method === "tree"
            ? await fetchAggregatedPaths(source, start_time, end_time, type, seconds)
            : await fetchPaths(source, start_time, end_time, type);
        if (version !== selectionVersion || mode.value !== "path" || pathMethod.value !== method) return;
        const tree = method === "tree" ? layoutPathTree(result, source, start_time) : null;
        setSettingsOpen(false);
        sequence.hidden = true;
        clearView();
        hideTree();
        if (tree) showTree(tree, data, type, format, boundaries);
        else if (method === "static") {
            const render = (paths, start, end) => {
                const events = staticPathEvents(paths, data.events, start, end);
                showStaticPaths(events, data, paths, source, type, start, end);
            };
            configureRangeSlider(datasetInfo.get(dataset.value), "path", async (start, end) => {
                const paths = await fetchPaths(source, start, end, type);
                if (version === selectionVersion) render(paths, start, end);
            });
            render(result, start_time, end_time);
        } else showSequence(data, result, source, type, format);
        status.textContent = "";
    } catch (error) {
        if (version === selectionVersion) status.textContent = error.message;
    } finally {
        if (version === selectionVersion) {
            slider.inert = false;
            updateActionButtons();
        }
    }
};
