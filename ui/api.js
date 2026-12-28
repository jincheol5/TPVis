async function request(path, options = {}) {
    const response = await fetch(path, options);
    if (!response.ok) {
        const {detail} = await response.json().catch(() => ({}));
        throw new Error(typeof detail === "string" ? detail : `${path} failed (HTTP ${response.status}).`);
    }
    if (response.status !== 204) return response.json();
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
    const [{node_list: nodes}, {event_list: events}] = await Promise.all([
        request("/graph/get_node_list", {method: "POST"}),
        request("/graph/get_event_list", {method: "POST"})
    ]);
    if (!Array.isArray(nodes) || !Array.isArray(events) || !events.length) {
        throw new Error("Missing graph data or empty event list.");
    }
    return {
        nodes: nodes.map(node => node.id),
        attributes: new Map(nodes.map(({id, attr}) => [
            id, Object.entries(attr ?? {}).filter(([, value]) => value != null)
        ])),
        events
    };
}
