// A node has a single rank across all snapshots, including inactive intervals.
export function nodeOrder({nodes, events, attributes}, ordering, bins) {
    const ids = new Set(nodes ?? attributes?.keys());
    for (const [source, target] of events) {
        ids.add(source);
        ids.add(target);
    }
    const sorted = [...ids].sort((a, b) => a - b);
    return ordering === "hierarchical" ? clusterOrder(sorted, bins) : sorted;
}

// Average-linkage clustering on undirected event frequencies. Keep only
// nonzero links and stop when all remaining groups are disconnected.
function clusterOrder(ids, bins) {
    const groups = new Map(ids.map(id => [id, {members: [id], weights: new Map()}]));
    for (const events of bins.values()) {
        for (const [a, b] of events) {
            if (a === b) continue;
            const left = groups.get(a).weights;
            const weight = (left.get(b) ?? 0) + 1;
            left.set(b, weight);
            groups.get(b).weights.set(a, weight);
        }
    }

    const isolated = [];
    for (const [id, group] of groups) {
        if (!group.weights.size) {
            isolated.push(id);
            groups.delete(id);
        }
    }
    while (groups.size > 1) {
        let best = 0, first, second;
        for (const [a, group] of groups) {
            for (const [b, weight] of group.weights) {
                if (a >= b) continue;
                const score = weight / (group.members.length * groups.get(b).members.length);
                if (score > best || (score === best && a === first && b < second)) {
                    best = score;
                    first = a;
                    second = b;
                }
            }
        }
        if (!best) break;
        const left = groups.get(first);
        const right = groups.get(second);
        left.members = left.members.concat(right.members);
        left.weights.delete(second);
        for (const [id, weight] of right.weights) {
            if (id === first) continue;
            const neighbor = groups.get(id);
            const combined = (left.weights.get(id) ?? 0) + weight;
            left.weights.set(id, combined);
            neighbor.weights.delete(second);
            neighbor.weights.set(first, combined);
        }
        groups.delete(second);
    }
    return [...groups.values()].flatMap(group => group.members).concat(isolated);
}

export function parallelLinks(events, left, right) {
    const links = new Map();
    for (const event of events) {
        const [source, target] = event;
        const key = source + ":" + target;
        if (!links.has(key)) {
            links.set(key, {source: left.get(source), target: right.get(target), events: []});
        }
        links.get(key).events.push(event);
    }
    return [...links.values()];
}

export function drawParallel({svg, layer, bars, series, first, end, onEdge, onNode}) {
    const root = d3.select(layer);
    layer.replaceChildren();
    const height = svg.clientHeight;
    const margin = bars.getBoundingClientRect().left - svg.getBoundingClientRect().left;
    const width = bars.clientWidth / (end - first);
    const ids = series.order;
    const gap = (height - 36) / Math.max(1, ids.length - 1);
    const axes = [];
    const links = [];
    let count = 0;
    for (let i = first; i <= end; i++) {
        const x = margin + (i - first) * width;
        const column = new Map(ids.map((id, rank) => [id, {
            id, x, y: ids.length === 1 ? height / 2 : 18 + gap * rank
        }]));
        if (i > first) {
            const events = series.bins.get(i - 1) ?? [];
            count += events.length;
            for (const link of parallelLinks(events, axes.at(-1).column, column)) links.push(link);
        }
        axes.push({x, column});
    }
    const edges = root.selectAll(".edge").data(links).enter().append("g")
        .attr("class", "edge").attr("aria-label", e => `${e.source.id} → ${e.target.id} · ${e.events.length} events`)
        .call(onEdge);
    edges.append("path").attr("class", "edge_line");
    edges.append("path").attr("class", "edge_hit");
    const paths = edges.selectAll("path");
    root.selectAll(".parallel_axis").data(axes).enter().append("line")
        .attr("class", "parallel_axis").attr("x1", a => a.x).attr("x2", a => a.x)
        .attr("y1", 0).attr("y2", height);

    // Invisible hit regions let the axis represent all nodes continuously.
    const nodes = root.selectAll(".node").data(axes.flatMap(a => [...a.column.values()]))
        .enter().append("rect").attr("class", "node")
        .attr("x", n => n.x - 5).attr("width", 10).attr("data-node-id", n => n.id)
        .attr("aria-label", n => "Node " + n.id).call(onNode);

    // Only the node dimension zooms; columns stay aligned with the histogram.
    function position(transform) {
        const y = n => transform.applyY(n.y);
        root.selectAll(".match_dot").attr("cy", y);
        const spacing = gap * transform.k;
        paths.attr("d", e => `M${e.source.x},${y(e.source)}L${e.target.x},${y(e.target)}`);
        const hitHeight = Math.min(32, spacing);
        nodes.attr("y", n => y(n) - hitHeight / 2).attr("height", hitHeight);
    }
    return {position, stats: `${ids.length} nodes · ${links.length} edges · ${count} events`};
}
