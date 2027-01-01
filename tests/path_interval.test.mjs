import test from "node:test";
import assert from "node:assert/strict";
import {intervalSeconds} from "../ui/interval.js";
import {fetchAggregatedPaths} from "../ui/api.js";

test("path interval uses seconds, including fractional splits and UTC calendar steps", () => {
    assert.equal(intervalSeconds(0, 3600, "minute", 10), 600);
    assert.equal(intervalSeconds(10, 109, "split", 2), 49.5);
    const start = Date.UTC(2024, 0, 31) / 1000;
    assert.equal(intervalSeconds(start, start + 1, "month", 1), 29 * 86400);
    assert.equal(intervalSeconds(start, start + 1, "year", 1), 366 * 86400);
});

test("aggregated request sends only the computed duration and path fields", async t => {
    const paths = [[], [], [[1, 2, 49.5]]];
    t.mock.method(globalThis, "fetch", async (url, options) => {
        assert.equal(url, "/path/get_aggregated_path_list");
        assert.equal(options.method, "POST");
        assert.deepEqual(JSON.parse(options.body), {
            source_id: 1, start_time: 0, end_time: 99, path_type: "shortest", time_interval: 49.5
        });
        return Response.json({aggregated_path_list: paths});
    });
    assert.deepEqual(await fetchAggregatedPaths(1, 0, 99, "shortest", intervalSeconds(0, 99, "split", 2)), paths);
});
