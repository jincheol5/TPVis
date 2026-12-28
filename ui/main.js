import {clearView, updateStaticRange, showGraph, setGraphFormat} from "./graph_view.js";
import * as demoGraph from "./data/demo.js";
import {intervalBoundary, intervalLimit} from "./interval.js";
import {fetchGraph} from "./api.js";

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
const isStatic = () => mode.value === "graph" && graphMethod.value === "static";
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

function splitSeconds() {
    return (endTime.valueAsNumber - startTime.valueAsNumber) / parts.valueAsNumber;
}

function updateInterval(clamp = true) {
    if (isStatic()) {
        startTime.setCustomValidity("");
        endTime.setCustomValidity(endTime.valueAsNumber < startTime.valueAsNumber
            ? "End time must be at or after start time." : "");
        return;
    }
    const unit = intervalUnit.value;
    const split = unit === "split";
    manualSteps.hidden = intervalCount.disabled = parts.required = split;
    splitSteps.hidden = parts.disabled = !split;
    const start = Number(startTime.value);
    const validRange = !split || (startTime.value !== "" && endTime.valueAsNumber > start);
    endTime.setCustomValidity(validRange ? "" : "Enter a time range with end after start.");
    const valid = !startTime.validity.badInput && Number.isFinite(intervalBoundary(start, "year", 10))
        && Number.isFinite(new Date(start * 1000).getTime());
    startTime.setCustomValidity(valid ? "" : "Enter a valid Unix timestamp in seconds.");
    if (!valid) {
        intervalHint.textContent = "Invalid start time.";
        up.disabled = down.disabled = true;
        return;
    }
    if (split) {
        if (!validRange || !parts.validity.valid) {
            intervalHint.textContent = validRange ? "Enter a positive whole number." : endTime.validationMessage;
            return;
        }
        const seconds = splitSeconds();
        const duration = seconds.toLocaleString("en-US", {maximumSignificantDigits: 12});
        intervalHint.textContent = `${duration} seconds per interval\nUnix timestamp: ${start + seconds}`;
        return;
    }
    // A short dataset can still be shown as one partial interval.
    const limit = Math.max(1, intervalLimit(start, unit, datasetInfo.get(dataset.value)?.end));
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
    const timestamp = intervalBoundary(start, unit, count);
    const seconds = Math.round(timestamp - start);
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
for (const input of [startTime, endTime]) {
    input.oninput = () => {
        if (input.min !== "" && input.valueAsNumber < Number(input.min)) input.value = input.min;
        if (input.max !== "" && input.valueAsNumber > Number(input.max)) input.value = input.max;
        updateInterval(false);
    };
    input.onchange = () => {
        if (input.value === "" && input.required) {
            input.value = input === startTime ? input.min : input.max;
        }
        updateInterval();
    };
}
parts.oninput = () => updateInterval();
intervalUnit.onchange = () => {
    if (intervalUnit.value !== "split") parts.value = "";
    updateInterval();
};

const timeInputs = ["start_time", "end_time", "time_interval", "interval_unit", "interval_parts", "timeline_format"].map(id => document.getElementById(id));
const timelineFormat = document.getElementById("timeline_format");
const times = {
    graph: {time_interval: "1", interval_unit: "year", timeline_format: "raw"},
    path: {time_interval: "1", timeline_format: "raw"}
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

const demoInfo = summarizeGraph(demoGraph);
const graphData = new Map([["demo", demoGraph]]);
const datasetInfo = new Map([["demo", demoInfo]]);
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
    clearView();
    status.textContent = "";
    updateActionButtons();
    if (!dataset.value && !settings.hidden) setSettingsOpen(false);
    const info = datasetInfo.get(dataset.value);
    document.getElementById("demo_badge").hidden = info !== demoInfo;
    const {start, end} = info ?? {start: "", end: ""};
    for (const key of Object.keys(demoInfo)) {
        const value = info?.[key] ?? 0;
        document.getElementById("info_" + key).textContent =
            key === "start" || key === "end" ? String(value) : value.toLocaleString("en-US");
    }
    for (const state of Object.values(times)) {
        state.start_time = String(start);
        state.end_time = String(end);
    }
    for (const input of [startTime, endTime]) {
        input.min = String(start);
        input.max = String(end);
        input.required = Boolean(info);
    }
    startTime.value = start;
    endTime.value = end;
    updateInterval();
}

dataset.value = "";
dataset.addEventListener("change", () => {
    const name = dataset.value;
    const version = ++selectionVersion;
    if (!name || name === "demo") {
        resetTimeRange();
        return;
    }
    const serverName = dataset.selectedOptions[0].dataset.serverName;
    graphData.delete(name);
    datasetInfo.delete(name);
    if (!settings.hidden) setSettingsOpen(false);
    resetTimeRange();
    status.textContent = "Loading dataset…";
    selectionQueue = selectionQueue.then(() => loadDataset(serverName, version));
});
resetTimeRange();

function updateGraphFields() {
    document.getElementById("interval_field").hidden = isStatic();
    document.getElementById("format_field").hidden = isStatic();
    document.getElementById("ordering_field").hidden =
        mode.value !== "graph" || graphMethod.value !== "timeline";
}
graphMethod.onchange = () => {
    updateGraphFields();
    updateInterval();
};

function updateMode() {
    updateGraphFields();
    for (const input of timeInputs) {
        times[currentMode][input.id] = input.value;
        input.value = times[mode.value][input.id] ?? (input === intervalUnit ? "day" : "");
    }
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

function configureRangeSlider(bounds, apply) {
    const slider = document.getElementById("range_slider");
    const left = document.getElementById("range_start");
    const right = document.getElementById("range_end");
    const span = bounds.end - bounds.start;
    function paint() {
        const offset = input => (input.valueAsNumber - bounds.start) / (span || 1) * 100 + "%";
        slider.style.setProperty("--from", offset(left));
        slider.style.setProperty("--to", offset(right));
    }
    for (const input of [left, right]) {
        input.disabled = span === 0;
        input.min = bounds.start;
        input.max = bounds.end;
        input.value = input === left ? startTime.value : endTime.value;
        input.oninput = () => {
            if (input === left) left.value = Math.min(left.valueAsNumber, right.valueAsNumber);
            else right.value = Math.max(right.valueAsNumber, left.valueAsNumber);
            paint();
            updateStaticRange(left.valueAsNumber, right.valueAsNumber);
        };
        input.onchange = () => apply(left.valueAsNumber, right.valueAsNumber);
    }
    paint();
}

visualize_btn.onclick = () => {
    status.textContent = "";

    if (!dataset.value) {
        status.textContent = "Select a dataset first.";
        return;
    }
    const inputs = isStatic() ? [startTime, endTime] : [startTime, endTime, parts, intervalCount];
    const invalid = inputs.find(input => !input.checkValidity());
    if (invalid) {
        setSettingsOpen(true);
        invalid.reportValidity();
        return;
    }
    if (mode.value === "graph") {
        const method = graphMethod.value;
        const step = parts.required ? parts.valueAsNumber : intervalCount.valueAsNumber;
        if (!isStatic() && (!(endTime.valueAsNumber > startTime.valueAsNumber) || !Number.isSafeInteger(step) || step < 1)) {
            setSettingsOpen(true);
            status.textContent = "Choose a positive interval and an end time after the start.";
            return;
        }
        if (!window.d3 || !graphData.has(dataset.value)) {
            status.textContent = "Unable to load D3 or the event data.";
            return;
        }
        setSettingsOpen(false);
        const data = graphData.get(dataset.value);
        const name = dataset.selectedOptions[0].text;
        const unit = intervalUnit.value;
        const ordering = document.getElementById("node_ordering").value;
        const format = timelineFormat.value;
        const render = (start, end) => showGraph(data, name, start, end, unit, step, format, method, ordering);
        if (method === "static") {
            configureRangeSlider(datasetInfo.get(dataset.value), (start, end) => {
                times.graph.start_time = String(start);
                times.graph.end_time = String(end);
                if (mode.value === "graph") {
                    startTime.value = start;
                    endTime.value = end;
                    updateInterval();
                }
                render(start, end);
            });
        }
        render(startTime.valueAsNumber, endTime.valueAsNumber);
        return;
    }
    status.textContent = "Path visualization is unavailable in the current API.";
};
