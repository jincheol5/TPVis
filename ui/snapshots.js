import {intervalBoundary, intervalLimit} from "./interval.js";

// Store only occupied intervals, even when the range spans millions of seconds.
export function partition(events, start, end, unit, step) {
    if (!(end > start) || !Number.isSafeInteger(step) || step < 1) {
        throw new RangeError("Choose a positive interval and an end time after the start.");
    }
    const split = unit === "split";
    const boundary = i => split
        ? start + (end - start) * i / step
        : intervalBoundary(start, unit, step, i);
    let size = step;
    if (!split) {
        size = Math.floor(intervalLimit(start, unit, end) / step);
        if (boundary(size) < end) size++;
    }
    function indexOf(t) {
        let lo = 0, hi = size;
        while (hi - lo > 1) {
            const mid = Math.floor((lo + hi) / 2);
            if (boundary(mid) <= t) lo = mid;
            else hi = mid;
        }
        return lo;
    }
    const bins = new Map();
    for (const event of events) {
        const t = event[2];
        if (t < start || t > end) continue;
        const i = indexOf(t);
        if (!bins.has(i)) bins.set(i, []);
        bins.get(i).push(event);
    }
    return {size, bins, time: i => i === size ? end : boundary(i)};
}

export function aggregate(events, nodeIds = []) {
    const ids = new Set(nodeIds), edges = new Map();
    for (const event of events) {
        const [source, target] = event;
        ids.add(source);
        ids.add(target);
        const key = Math.min(source, target) + ":" + Math.max(source, target);
        if (!edges.has(key)) edges.set(key, {source, target, reciprocal: false, events: []});
        const edge = edges.get(key);
        if (edge.source !== source) edge.reciprocal = true;
        edge.events.push(event);
    }
    return {nodes: Array.from(ids, id => ({id})), links: [...edges.values()]};
}
