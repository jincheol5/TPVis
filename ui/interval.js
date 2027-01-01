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

export function intervalSeconds(start, end, unit, step) {
    return unit === "split" ? (end - start) / step : intervalBoundary(start, unit, step) - start;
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

export function formatTimestamp(seconds, format = "raw") {
    if (format === "raw") return String(seconds);
    return new Date(seconds * 1000).toISOString().slice(0, rangeFormats[format].length).replace("T", " ");
}

export const rangeFormats = {
    year: "YYYY", month: "YYYY-MM", day: "YYYY-MM-DD", hour: "YYYY-MM-DD HH",
    minute: "YYYY-MM-DD HH:mm", second: "YYYY-MM-DD HH:mm:ss", raw: "Unix seconds"
};

// An edited end includes the last second of the entered UTC period.
export function parseRangeTime(value, format, isEnd = false) {
    if (!value.trim()) return NaN;
    if (format === "raw") {
        const seconds = Number(value);
        return Number.isFinite(new Date(seconds * 1000).getTime()) ? seconds : NaN;
    }
    const length = rangeFormats[format].length;
    if (value.length !== length) return NaN;
    const full = value + "0000-01-01 00:00:00".slice(length);
    const start = Date.parse(full.replace(" ", "T") + "Z") / 1000;
    if (!Number.isFinite(start) || formatTimestamp(start, format) !== value) return NaN;
    return isEnd ? intervalBoundary(start, format, 1) - 1 : start;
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
