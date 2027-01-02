import test from "node:test";
import assert from "node:assert/strict";
import {maximalPaths, staticPathEvents} from "../ui/sequence_filter.js";
import {fetchPaths} from "../ui/api.js";

test("sequence requests only destination paths from the server", async t => {
    const paths = [[], [], [[1,2,10]], [[1,2,10],[2,3,20]], []];
    t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "/path/get_path_list");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), {
            source_id: 1, start_time: 0, end_time: 20, path_type: "foremost"
        });
        return Response.json({path_list: paths});
    });
    assert.deepEqual(await fetchPaths(1, 0, 20, "foremost"), paths);
});

test("failed path requests surface the API error", async t => {
    t.mock.method(globalThis, "fetch", async () => Response.json({detail: "Unavailable"}, {status: 503}));
    await assert.rejects(fetchPaths(1, 0, 20, "shortest"), /Unavailable/);
});

test("maximal display hides only exact event prefixes and preserves the full list", () => {
    const paths = [
        {id: 4, edges: [[1,2,10],[2,3,20],[3,4,30]]},
        {id: 2, edges: [[1,2,10]]},
        {id: 3, edges: [[1,3,40]]},
        {id: 5, edges: [[1,2,10],[2,5,25]]}
    ];
    const before = structuredClone(paths);
    assert.deepEqual(maximalPaths(paths).map(p => p.id).sort(), [3,4,5]);
    assert.deepEqual(paths, before);
    assert.deepEqual(maximalPaths([]), []);
});

test("different traversal timestamps do not form a prefix", () => {
    const paths = [{edges: [[1,2,10]]}, {edges: [[1,2,12],[2,3,20]]}];
    assert.equal(maximalPaths(paths).length, 2);
});

test("static paths include interval events only for traversed directions, once per dataset event", () => {
    const paths = [[], [], [[1,2,10]], [[1,2,10],[2,3,20]], [[1,2,10],[2,4,22]]];
    const events = [[1,2,9],[1,2,10],[2,1,11],[1,2,12],[1,2,12],[2,3,20],[3,4,21],[2,4,22],[2,4,25]];
    assert.deepEqual(staticPathEvents(paths, events, 10, 22),
        [[1,2,10],[1,2,12],[1,2,12],[2,3,20],[2,4,22]]);
    assert.deepEqual(staticPathEvents([[],[],[]], events, 10, 22), []);
});
