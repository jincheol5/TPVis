import {backwardStates} from "../ui/backward.js";
import test from "node:test";
import assert from "node:assert/strict";
import {layoutPathTree, treeBoundaries, treeNodeRadius} from "../ui/path_tree.js";

test("a dense subtree does not shrink isolated nodes on the same or earlier axes", () => {
    const paths = Array.from({length: 1500}, (_, i) => [[1,1,10],[1,2,20],[2,i+5,30]]);
    paths.push([[1,3,10]], [[1,1,10],[1,4,20],[4,1505,30]]);
    const {columns} = layoutPathTree(paths, 1, 0);
    assert.equal(treeNodeRadius(columns[0], 0, 0.6, 15), 15);
    assert.equal(treeNodeRadius(columns[1], 0, 0.6, 15), 10);
    assert.equal(treeNodeRadius(columns[1], 1, 0.6, 15), 10);
    assert.equal(treeNodeRadius(columns[3], 1, 0.6, 15), 1);
    assert.equal(treeNodeRadius(columns[3], 1, 20, 15), 5);
    assert.equal(treeNodeRadius(columns[3], 1, 30, 15), 10);
});

test("merge only shared prefixes and keep different histories for a common ID", () => {
    const tree = layoutPathTree([[], [], [[1,2,10],[2,5,20],[5,6,23]],
        [[1,2,10],[2,4,20]], [[1,3,10],[3,5,20],[5,7,23]]], 1, 0);
    assert.equal(tree.leaves, 3);
    assert.deepEqual(tree.columns.map(c => c.length), [1,2,3,2]);
    assert.deepEqual(tree.columns.map(c => c[0].time), [0,10,20,23]);
    assert.deepEqual(tree.columns[2].filter(n => n.id === 5).map(n => n.parent.id), [2,3]);
    assert.equal(tree.columns[1][0].row, 0.5);
    assert.equal(tree.root.row, 1.25);
});

test("waiting steps retain distinct time axes and fractional timestamps", () => {
    const {columns} = layoutPathTree([[],[],[[1,1,49.5],[1,2,99]]], 1, 0);
    assert.deepEqual(columns.map(c => [c[0].id,c[0].time]), [[1,0],[1,49.5],[2,99]]);
    assert.deepEqual(columns.map(c => treeNodeRadius(c, 0, 20, 15)), [15,10,10]);
    assert.equal(layoutPathTree([[],[]],1,0).leaves,0);
    assert.throws(() => layoutPathTree([[[2,3,10]]],1,0), /Inconsistent/);
});

test("deep waiting chains do not require recursive layout", () => {
    const path = Array.from({length: 12000}, (_,i) => [1,1,i+1]);
    path.push([1,2,12001]);
    const tree = layoutPathTree([[],[],path],1,0);
    assert.equal(tree.columns.length,12002);
    assert.equal(tree.leaves,1);
});

test("timeline covers all intervals even when paths end early", () => {
    const ticks = treeBoundaries(10, 109, 9.9, 10);
    assert.equal(ticks.length, 11);
    assert.equal(ticks[0], 10);
    assert.equal(ticks.at(-1), 109);
    assert.deepEqual(treeBoundaries(10, 33, 10), [10, 20, 30, 33]);
});

test("backward search follows each occurrence without tracing sibling branches", () => {
    const {columns} = layoutPathTree([
        [[1,2,10],[2,5,20],[5,5,30],[5,6,40]],
        [[1,2,10],[2,4,20]],
        [[1,3,10],[3,5,20],[5,7,30]]
    ], 1, 0);
    const marked = backwardStates(columns, 5);
    assert.deepEqual([...marked].map(n => n.id).sort(), [1,2,3,5,5,5]);
    assert.equal(backwardStates(columns, 9).size, 0);
});
