import json
import unittest

from fastapi import FastAPI

from api.path_api import path_router
from core import TPVisClient
from graph import TemporalGraph


class PathApiTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(path_router)
        client = self.app.state.tpvis_client = TPVisClient()
        self.graph = client.graph = TemporalGraph()
        self.graph.set_dataset("test", {"n_node": 3}, [(1, 2, 10), (2, 3, 80)], None)

    async def post(self, status=200, endpoint="get_aggregated_path_list", **fields):
        body = dict(source_id=1, start_time=0, end_time=100, path_type="shortest")
        body.update(fields)
        messages = []

        async def receive():
            return {"type": "http.request", "body": json.dumps(body).encode()}

        async def send(message):
            messages.append(message)

        await self.app({
            "type": "http", "method": "POST", "path": "/path/" + endpoint,
            "query_string": b"", "headers": [(b"content-type", b"application/json")]
        }, receive, send)
        self.assertEqual(messages[0]["status"], status, messages)
        return json.loads(messages[1]["body"])

    async def test_sequence_response(self):
        paths = [[], [], [[1,2,10]], [[1,2,10],[2,3,80]]]
        for kind in ("foremost", "shortest"):
            result = await self.post(endpoint="get_path_list", path_type=kind)
            self.assertEqual(result, {"path_list": paths})

    async def test_sequence_keeps_distinct_histories(self):
        self.graph.set_dataset("test", {"n_node": 4},
                               [(1,2,10), (2,3,20), (3,4,30), (1,3,40)], None)
        result = await self.post(endpoint="get_path_list")
        self.assertEqual(result["path_list"][3], [[1,3,40]])
        self.assertEqual(result["path_list"][4], [[1,2,10],[2,3,20],[3,4,30]])

    async def test_seconds(self):
        expected = {"aggregated_path_list": [[], [], [], [[1, 2, 60], [2, 3, 100]]]}
        self.assertEqual(await self.post(time_interval=60), expected)
        self.assertEqual(await self.post(time_interval=60, path_type="foremost"), expected)

    async def test_equal_intervals(self):
        result = await self.post(time_interval=49.5, end_time=99)
        self.assertEqual(result["aggregated_path_list"][3], [[1, 2, 49.5], [2, 3, 99]])

    async def test_fractional_boundary(self):
        self.graph.event_list = [(1, 2, 1)]
        result = await self.post(time_interval=1 / 49, end_time=1)
        self.assertEqual(len(result["aggregated_path_list"][2]), 49)

    async def test_invalid_requests(self):
        for fields in [{}, {"time_interval": 0}, {"interval_unit": "split", "interval_parts": 2},
                       {"time_interval": 1, "source_id": 0}, {"time_interval": -1}]:
            await self.post(422, **fields)
