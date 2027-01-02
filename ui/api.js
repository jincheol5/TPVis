async function request(path, options = {}) {
    const response = await fetch(path, options);
    if (!response.ok) {
        const {detail} = await response.json().catch(() => ({}));
        throw new Error(typeof detail === "string" ? detail : `${path} failed (HTTP ${response.status}).`);
    }
    if (response.status !== 204) return response.json();
}

export function checkDatabase() {
    return request("/db/status", {cache: "no-store", signal: AbortSignal.timeout(4000)});
}

export function connectDatabase(port) {
    return request("/db/connect", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({port}), signal: AbortSignal.timeout(8000)
    });
}

export function uploadDataset(files) {
    return request("/dataset/upload_dataset", {method: "POST", body: files});
}

export async function listDatasetNames() {
    const {all_dataset_name: names} = await request("/dataset/get_all_dataset_name", {cache: "no-store"});
    if (!Array.isArray(names)) throw new Error("Invalid dataset list.");
    return names;
}

export async function fetchGraph(name) {
    await request("/dataset/set_dataset/" + encodeURIComponent(name), {method: "POST"});
    const [{node_list: nodeList}, {event_list: events}] = await Promise.all([
        request("/graph/get_node_list", {method: "POST"}),
        request("/graph/get_event_list", {method: "POST"})
    ]);
    if (!Array.isArray(nodeList) || !nodeList.length || !Array.isArray(events) || !events.length) {
        throw new Error("Missing graph data or empty event list.");
    }
    // Index 0 is reserved. Node IDs start at 1.
    const nodes = Array.from({length: nodeList.length - 1}, (_, i) => i + 1);
    return {
        nodes,
        attributes: new Map(nodes.map(id => [
            id, Object.entries(nodeList[id]).filter(([, value]) => value != null)
        ])),
        events
    };
}

export async function fetchPaths(source_id, start_time, end_time, path_type) {
    const {path_list} = await request("/path/get_path_list", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({source_id, start_time, end_time, path_type})
    });
    if (!Array.isArray(path_list)) {
        throw new Error("Invalid path response.");
    }
    return path_list;
}

export async function fetchAggregatedPaths(source_id, start_time, end_time, path_type, time_interval) {
    const {aggregated_path_list} = await request("/path/get_aggregated_path_list", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({source_id, start_time, end_time, path_type, time_interval})
    });
    return aggregated_path_list;
}
