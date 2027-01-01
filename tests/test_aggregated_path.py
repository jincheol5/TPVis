import unittest
from copy import deepcopy

from core import TPVisClient
from graph import TemporalGraph
from utils import GraphAlgorithm as Algo


class AggregatedPathTests(unittest.TestCase):
    def test_client_paths_use_end_time_after_last_event(self):
        events = [(1, 2, 3), (2, 3, 7), (2, 5, 15), (3, 4, 25), (5, 6, 38)]
        client = TPVisClient()
        client.graph = TemporalGraph()
        client.graph.set_dataset("test", {"n_node": 7}, events, None)
        for kind in ("foremost", "shortest"):
            with self.subTest(kind=kind):
                paths = client.get_temporal_path_list(1, 0, 40, kind)
                original = deepcopy(paths)
                result = Algo.compute_aggregated_path(paths, 0, 40, 10)
                self.assertEqual(result, [
                    [], [], [], [],
                    [[1, 3, 10], [3, 3, 20], [3, 4, 30]],
                    [],
                    [[1, 2, 10], [2, 5, 20], [5, 5, 30], [5, 6, 40]], []
                ])
                self.assertEqual(paths, original)

    def test_shortcut_does_not_overwrite_historical_parent(self):
        paths = [[], [], [[1, 2, 10]], [[1, 3, 40]],
                 [[1, 2, 10], [2, 3, 20], [3, 4, 30]]]
        result = Algo.compute_aggregated_path(paths, 0, 40, 10)
        self.assertEqual(result[3], [[1, 1, 10], [1, 1, 20], [1, 1, 30], [1, 3, 40]])
        self.assertEqual(result[4], paths[4])

    def test_start_and_right_boundaries(self):
        paths = [[], [[2, 1, 5]], [], [[2, 1, 5], [1, 3, 15]],
                 [[2, 1, 5], [1, 3, 15], [3, 4, 16]]]
        self.assertEqual(Algo.compute_aggregated_path(paths, 5, 16, 10), [
            [], [[2, 1, 15]], [], [], [[2, 3, 15], [3, 4, 16]]
        ])

    def test_aggregate_before_removing_prefixes(self):
        paths = [[], [], [[1, 2, 3]], [[1, 2, 3], [2, 3, 7]],
                 [[1, 2, 3], [2, 3, 7], [3, 4, 25]]]
        self.assertEqual(Algo.compute_aggregated_path(paths, 0, 30, 10), [
            [], [], [[1, 2, 10]], [], [[1, 3, 10], [3, 3, 20], [3, 4, 30]]
        ])

    def test_empty_and_single_time(self):
        for paths in ([[], [], []], [[], [[2, 1, 0]], []]):
            self.assertEqual(Algo.compute_aggregated_path(paths, 0, 0, 1), paths)

    def test_invalid_inputs(self):
        paths = [[], [], [[1, 2, 5]]]
        for args in [(0, 5, 0), (5, 0, 1), (0, 4, 1)]:
            with self.assertRaises(ValueError):
                Algo.compute_aggregated_path(paths, *args)
