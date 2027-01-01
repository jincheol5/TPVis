// Every edge advances exactly one column, including waiting edges. Merge only
// common prefixes: a node reached via two parents must retain both histories.
export function layoutPathTree(paths, source, start) {
    const root = {id: source, time: start, depth: 0, children: new Map()};
    const columns = [[root]];
    for (const path of paths) {
        let parent = root;
        for (const [from, id, time] of path) {
            const depth = parent.depth + 1;
            const column = columns[depth] ??= [];
            if (from !== parent.id || !Number.isFinite(time) || time < parent.time ||
                (column.length && column[0].time !== time)) {
                throw new Error("Inconsistent aggregated path data.");
            }
            if (!parent.children.has(id)) {
                const child = {id, time, depth, parent, children: new Map()};
                parent.children.set(id, child);
                column.push(child);
            }
            parent = parent.children.get(id);
        }
    }

    // Iterative postorder avoids recursion limits for long waiting chains.
    const order = [];
    const stack = [root];
    while (stack.length) {
        const node = stack.pop();
        order.push(node);
        for (const child of node.children.values()) stack.push(child);
    }
    let leaves = 0;
    for (const node of order.reverse()) {
        const children = [...node.children.values()];
        node.leaf = !children.length;
        node.row = node.leaf ? leaves++ : (children[0].row + children.at(-1).row) / 2;
        delete node.children;
    }
    // Input paths can interleave branches. Compare neighbors in screen order.
    for (const column of columns) column.sort((a, b) => a.row - b.row);
    return {root, columns, leaves: root.leaf ? 0 : leaves};
}

export function treeNodeRadius(column, index, dy, sourceRadius) {
    const {row, depth} = column[index];
    if (depth === 0) return sourceRadius;
    const medium = sourceRadius * 2 / 3;
    const above = column[index - 1]?.row ?? -Infinity;
    const below = column[index + 1]?.row ?? Infinity;
    const gap = Math.min(row - above, below - row) * dy;
    if (gap >= medium * 2.5) return medium;
    return Math.min(medium / 2, Math.max(1, gap * 0.39));
}

// The API stops at each leaf. Empty intervals still belong to the selected range.
export function treeBoundaries(start, end, seconds, parts = null) {
    const count = parts ?? Math.ceil((end - start) / seconds);
    return Array.from({length: count + 1}, (_, i) => i === count ? end : start + i * seconds);
}
