const secondsPerUnit = {day: 86400, week: 604800, hour: 3600, minute: 60, second: 1};

// Anchor each boundary to the original UTC date so short months do not shift later dates.
export function intervalBoundary(start, unit, count, index = 1) {
    const amount = count * index;
    if (unit in secondsPerUnit) return start + amount * secondsPerUnit[unit];

    const date = new Date(start * 1000);
    const day = date.getUTCDate();
    const months = unit === "year" ? amount * 12 : amount;
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(day, date.getUTCDate()));
    return date.getTime() / 1000;
}

export function intervalLimit(start, unit, end = intervalBoundary(start, "year", 10)) {
    if (end <= start) return 0;
    if (unit in secondsPerUnit) return Math.floor((end - start) / secondsPerUnit[unit]);

    const from = new Date(start * 1000);
    const to = new Date(end * 1000);
    const years = to.getUTCFullYear() - from.getUTCFullYear();
    const count = unit === "year" ? years : years * 12 + to.getUTCMonth() - from.getUTCMonth();
    return intervalBoundary(start, unit, count) > end ? count - 1 : count;
}

const formatLengths = {year: 4, month: 7, day: 10, hour: 13, minute: 16, second: 19};

export function formatTimestamp(seconds, format = "raw") {
    if (format === "raw") return String(seconds);
    return new Date(seconds * 1000).toISOString().slice(0, formatLengths[format]).replace("T", " ");
}

export function labelsOverlap(labels) {
    let right = -Infinity;
    for (const label of labels) {
        const box = label.getBoundingClientRect();
        if (box.left < right + 8) return true;
        right = box.right;
    }
    return false;
}
