import {maximalPaths} from "./sequence_filter.js?v=2";
import {formatTimestamp} from "./interval.js?v=2";
import {showNodeDetails} from "./graph_view.js?v=12";

const el = id => document.getElementById(id);
const pageSize = 10;

// Keep the endpoints pinned, but mark any hidden part of a long path.
function markOverflow(track) {
    const {scrollWidth, clientWidth, scrollLeft} = track;
    const range = scrollWidth - clientWidth;
    const row = track.parentElement;
    row.classList.toggle("scrollable", range > 0);
    track.classList.toggle("more_left", scrollLeft > 1);
    track.classList.toggle("more_right", range - scrollLeft > 1);
    if (range <= 0) return;
    const width = Math.max(5, 100 * clientWidth / scrollWidth);
    const progress = Math.max(0, Math.min(1, scrollLeft / range));
    row.style.setProperty("--thumb-width", width + "%");
    row.style.setProperty("--thumb-left", progress * (100 - width) + "%");
}
const trackSizes = new ResizeObserver(entries => {
    for (const {target} of entries) markOverflow(target);
});

function enablePathDrag(row, track) {
    let pointer = null;
    let startX, startScroll;
    let dragged = false;
    row.onpointerdown = event => {
        if (!event.isPrimary || event.button !== 0) return;
        dragged = false;
        // Touch devices already support native scrolling inside the track.
        if (event.pointerType === "touch" || !row.classList.contains("scrollable")) return;
        pointer = event.pointerId;
        startX = event.clientX;
        startScroll = track.scrollLeft;
        event.target.setPointerCapture(pointer);
    };
    row.onpointermove = event => {
        if (event.pointerId !== pointer) return;
        const delta = event.clientX - startX;
        if (!dragged && Math.abs(delta) < 5) return;
        dragged = true;
        row.classList.add("dragging");
        track.scrollLeft = startScroll - delta;
    };
    row.onlostpointercapture = event => {
        if (event.pointerId !== pointer) return;
        pointer = null;
        row.classList.remove("dragging");
    };
    row.addEventListener("click", event => {
        if (dragged && event.detail > 0) event.stopPropagation();
    }, true);
}

function pathRow(destination, index, attributes, format, match) {
    const row = document.createElement("div");
    row.className = "sequence_row";
    const number = document.createElement("span");
    number.textContent = index;
    const track = document.createElement("div");
    track.className = "sequence_track";
    track.onscroll = () => markOverflow(track);
    trackSizes.observe(track);
    const hops = document.createElement("span");
    hops.textContent = destination.hop + (destination.hop === 1 ? " hop" : " hops");
    const hint = document.createElement("div");
    hint.className = "sequence_drag_hint";
    hint.textContent = "↔ Drag";
    hint.append(document.createElement("div"));
    row.append(number, track, hops, hint);
    enablePathDrag(row, track);

    const {edges, hop} = destination;
    for (let i = 0; i <= hop; i++) {
        const id = i === 0 ? edges[0][0] : edges[i - 1][1];
        if (i > 0) {
            const arrow = document.createElement("span");
            arrow.className = "sequence_arrow";
            track.append(arrow);
        }
        const node = document.createElement("button");
        const role = i === 0 ? "Source" : i === hop ? "Destination" : "Intermediate";
        node.textContent = id;
        if (id === match) node.classList.add("path_match");
        node.setAttribute("aria-label", role + " node " + id);
        node.setAttribute("aria-haspopup", "dialog");
        node.onclick = () => {
            const time = i === 0 ? null : edges[i - 1][2];
            showNodeDetails(id, attributes, i === 0 ? "" :
                `Hop: ${i} of ${hop}\nArrival Time: ${formatTimestamp(time, "second")} UTC (${time})`);
        };
        track.append(node);
    }
    const arrival = document.createElement("small");
    arrival.textContent = formatTimestamp(destination.t, format);
    row.append(arrival);
    return row;
}

export function showSequence(data, pathList, source, type, format) {
    const allPaths = [];
    pathList.forEach((edges, id) => {
        if (edges.length) allPaths.push({id, edges, hop: edges.length, t: edges.at(-1)[2]});
    });
    const contains = (path, id) => path.edges.some(([, node]) => node === id);
    const rows = el("sequence_rows");
    const input = el("path_page");
    const sort = el("path_sort");
    const direction = el("path_direction");
    const display = el("path_display");
    const search = el("path_node");
    const method = type === "foremost" ? "Foremost" : "Shortest";
    el("sequence").hidden = false;
    el("sequence_summary").textContent = `Path type: ${method} Path`;
    el("arrival_format").textContent = format === "raw" ? "Arrival · Unix seconds" : "Arrival · UTC";
    let maximal;
    let match = null;

    let paths;
    let pages;

    function refresh() {
        const key = sort.value;
        const sign = direction.value === "asc" ? 1 : -1;
        if (display.value === "maximal") maximal ??= maximalPaths(allPaths);
        const displayed = display.value === "maximal" ? maximal : allPaths;
        paths = displayed.filter(path => match === null || contains(path, match));
        paths.sort((a, b) => sign * (a[key] - b[key]) || a.id - b.id);
        pages = Math.ceil(paths.length / pageSize);
        el("path_filter").textContent = match === null ? "" : `Node ${match} · ${paths.length} matching ${paths.length === 1 ? "path" : "paths"}`;
        el("sequence").querySelector("footer").hidden = !pages;
        if (!pages) {
            trackSizes.disconnect();
            rows.textContent = match === null ? "No reachable destinations in this time range."
                : `No paths include node ${match} in this time range.`;
            return;
        }
        input.max = pages;
        el("path_total").textContent = "of " + pages;
        render(1);
    }

    function clearSearch() {
        search.value = "";
        search.setCustomValidity("");
        match = null;
        refresh();
    }

    sort.onchange = direction.onchange = display.onchange = refresh;
    el("path_clear").onclick = clearSearch;
    search.oninput = () => {
        search.setCustomValidity("");
        if (!search.value && match !== null) clearSearch();
    };
    el("path_search").onsubmit = event => {
        event.preventDefault();
        const id = Number(search.value);
        if (id === source) search.setCustomValidity(`Node ${source} is the source. Choose another node.`);
        else if (!data.nodes.includes(id)) search.setCustomValidity("Enter a valid node ID from this dataset.");
        if (!search.reportValidity()) return;
        match = id;
        refresh();
    };

    function render(page) {
        const offset = (page - 1) * pageSize;
        const visible = paths.slice(offset, offset + pageSize);
        trackSizes.disconnect();
        rows.replaceChildren(...visible.map((path, i) => pathRow(path, offset + i + 1, data.attributes, format, match)));
        rows.scrollTop = 0;
        input.value = page;
        el("sequence_count").textContent = paths.length === 1 ? "1 path"
            : `${offset + 1}–${offset + visible.length} of ${paths.length} paths`;
        el("path_prev").disabled = page === 1;
        el("path_next").disabled = page === pages;
        el("path_prev").onclick = () => render(page - 1);
        el("path_next").onclick = () => render(page + 1);
        input.onchange = () => render(input.value && input.validity.valid ? input.valueAsNumber : page);
    }
    clearSearch();
}
