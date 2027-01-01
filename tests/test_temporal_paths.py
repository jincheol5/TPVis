import unittest

from core import TPVisClient
from graph import TemporalGraph
from utils import GraphAlgorithm


class TemporalPathTests(unittest.TestCase):
    def setUp(self):
        self.client = TPVisClient()
        self.client.graph = TemporalGraph()
        self.client.graph.set_dataset("test", {"n_node": 5}, [], None)

    def test_later_shortcut_preserves_earlier_path(self):
        self.client.graph.event_list = [(1, 2, 10), (2, 3, 20), (3, 4, 30), (1, 3, 40)]
        self.assertEqual(self.client.get_temporal_path_list(1, 0, 40, "shortest"), [
            [], [], [[1, 2, 10]], [[1, 3, 40]],
            [[1, 2, 10], [2, 3, 20], [3, 4, 30]], []
        ])

        self.assertEqual(self.client.get_temporal_path_list(1, 0, 40, "foremost"), [
            [], [], [[1, 2, 10]], [[1, 2, 10], [2, 3, 20]],
            [[1, 2, 10], [2, 3, 20], [3, 4, 30]], []
        ])

    def test_single_source_tables_and_history(self):
        events = [(1, 2, 1), (2, 3, 2), (3, 4, 3), (1, 3, 3), (3, 5, 3)]
        foremost = GraphAlgorithm.compute_foremost_path(events, 5, source_id=1)
        self.assertEqual(foremost.shape, (6, 4))
        self.assertEqual(foremost[3].tolist(), [1, 2, 2, 2])
        table, history = GraphAlgorithm.compute_shortest_path(iter(events), 5, source_id=1)
        self.assertEqual(table.shape, (6, 5))
        self.assertEqual(table[3].tolist(), [1, 1, 1, 3, 3])
        self.assertEqual(table[5].tolist(), [1, 3, 3, 1, 3])
        self.assertEqual(history[3, 3], (1, -1))
        self.assertEqual(history[4, 3], (3, 2))
        self.assertEqual(history[5, 3], (3, 2))

    def test_inclusive_window_excludes_earlier_prefix_and_later_shortcut(self):
        self.client.graph.event_list = [
            (1, 2, 9), (2, 3, 10), (1, 4, 10), (4, 5, 20), (1, 5, 21)
        ]
        for kind in ("foremost", "shortest"):
            self.assertEqual(self.client.get_temporal_path_list(1, 10, 20, kind), [
                [], [], [], [], [[1, 4, 10]], [[1, 4, 10], [4, 5, 20]]
            ])
            self.assertEqual(self.client.get_temporal_path_list(1, 11, 19, kind), [
                [], [], [], [], [], []
            ])

    def test_single_timestamp_and_reversed_window(self):
        self.client.graph.event_list = [(1, 2, 0), (2, 3, 0), (1, 4, 0)]
        for kind in ("foremost", "shortest"):
            self.assertEqual(self.client.get_temporal_path_list(1, 0, 0, kind), [
                [], [], [[1, 2, 0]], [], [[1, 4, 0]], []
            ])
            with self.assertRaises(ValueError):
                self.client.get_temporal_path_list(1, 1, 0, kind)

    def test_invalid_path_type(self):
        with self.assertRaises(ValueError):
            self.client.get_temporal_path_list(1, 0, 40, "unknown")

    def test_same_timestamp_uses_previous_path(self):
        self.client.graph.event_list = [
            (2, 1, 0), (1, 3, 1), (2, 3, 2), (3, 4, 2), (4, 5, 2), (2, 3, 3)
        ]
        self.assertEqual(self.client.get_temporal_path_list(2, 0, 40, "shortest"), [
            [], [[2, 1, 0]], [], [[2, 3, 2]],
            [[2, 1, 0], [1, 3, 1], [3, 4, 2]], []
        ])

    def test_empty_stream_and_invalid_source(self):
        for kind in ("foremost", "shortest"):
            self.assertEqual(self.client.get_temporal_path_list(5, 0, 40, kind), [[] for _ in range(6)])
            for source in (0, 6):
                with self.assertRaises(ValueError):
                    self.client.get_temporal_path_list(source, 0, 40, kind)
