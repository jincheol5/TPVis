import json
import unittest
from unittest.mock import patch, MagicMock

from pymongo.errors import ServerSelectionTimeoutError

from api.main import app


class DatabaseStatusTests(unittest.IsolatedAsyncioTestCase):
    async def request(self, path, port=None, expected=200):
        messages = []

        async def receive():
            return {"type": "http.request", "body": json.dumps({"port": port}).encode()}

        async def send(message):
            messages.append(message)

        await app({"type": "http", "method": "POST" if port is not None else "GET",
                   "path": path, "headers": [(b"content-type", b"application/json")],
                   "query_string": b""}, receive, send)
        self.assertEqual(messages[0]["status"], expected, messages)
        return json.loads(messages[1]["body"])

    async def test_manual_connection_and_status(self):
        with patch("module.db_module.MongoClient") as mongo:
            client = mongo.return_value
            async with app.router.lifespan_context(app):
                self.assertEqual(await self.request("/db/status"), {"connected": False, "port": None})
                await self.request("/dataset/get_all_dataset_name", expected=503)
                for port in [0, 65536, 2.5, True]:
                    await self.request("/db/connect", port, 422)
                mongo.assert_not_called()
                result = await self.request("/db/connect", 27018)
                self.assertEqual(result, {"connected": True, "port": 27018})
                mongo.assert_called_once_with("mongodb://127.0.0.1:27018/")
                client.admin.command.assert_called_once_with("ping")
                client.admin.command.side_effect = [ServerSelectionTimeoutError("offline"), {"ok": 1}]
                self.assertFalse((await self.request("/db/status"))["connected"])
                self.assertEqual(await self.request("/db/status"), result)
            client.close.assert_called_once()

    async def test_failed_switch_and_retry(self):
        first, failed, new = MagicMock(), MagicMock(), MagicMock()
        failed.admin.command.side_effect = ServerSelectionTimeoutError("offline")
        with patch("module.db_module.MongoClient", side_effect=[first, failed, new]):
            async with app.router.lifespan_context(app):
                original = await self.request("/db/connect", 27017)
                self.assertEqual(await self.request("/db/connect", 27018),
                                 {"connected": False, "port": 27018})
                failed.close.assert_called_once()
                first.close.assert_not_called()
                self.assertEqual(await self.request("/db/status"), original)
                self.assertTrue((await self.request("/db/connect", 27019))["connected"])
                first.close.assert_called_once()
            new.close.assert_called_once()
