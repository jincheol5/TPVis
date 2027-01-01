// Trace state objects, not node IDs. The same ID can have different parents
// in different branches and at different times.
export function backwardStates(columns, id) {
    const marked = new Set();
    for (const column of columns) {
        for (const node of column) {
            if (node.id !== id) continue;
            for (let step = node; step && !marked.has(step); step = step.parent) {
                marked.add(step);
            }
        }
    }
    return marked;
}

export function bindBackward(form, source, nodes, highlight) {
    const input = form.querySelector("input");
    let active = null;
    input.value = "";
    input.setCustomValidity("");

    function clear() {
        input.setCustomValidity("");
        if (active !== null) highlight(null);
        active = null;
    }
    input.oninput = clear;
    form.onreset = clear;
    form.onsubmit = event => {
        event.preventDefault();
        const id = Number(input.value);
        if (id === source) input.setCustomValidity("Choose a node other than the source.");
        else if (!nodes.includes(id)) input.setCustomValidity("Enter a valid node ID from this dataset.");
        else if (!highlight(id)) input.setCustomValidity("This node is not in the current paths.");
        else active = id;
        input.reportValidity();
    };
}
