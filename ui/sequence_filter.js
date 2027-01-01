// A strict prefix sorts immediately before one of its extensions. Compare
// complete edge events so equal node sequences at different times stay distinct.
function compareEvents(a, b) {
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function maximalPaths(paths) {
    const ordered = paths.slice().sort(({edges: a}, {edges: b}) => {
        for (let i = 0; i < Math.min(a.length, b.length); i++) {
            const difference = compareEvents(a[i], b[i]);
            if (difference) return difference;
        }
        return a.length - b.length;
    });
    return ordered.filter(({edges}, i) => {
        const next = ordered[i + 1]?.edges;
        return !next || edges.length >= next.length ||
            edges.some((edge, j) => compareEvents(edge, next[j]) !== 0);
    });
}
