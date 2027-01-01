import unittest
from unittest.mock import patch

from fastapi import Request
from pymongo.errors import ServerSelectionTimeoutError

from api.main import app, db_status


class DatabaseStatusTests(unittest.IsolatedAsyncioTestCase):
    async def test_offline_startup_and_reconnection(self):
        offline = ServerSelectionTimeoutError("offline")
        with patch("module.db_module.MongoClient") as mongo:
            client = mongo.return_value
            client["TPVis"].list_collection_names.side_effect = offline
            client.admin.command.side_effect = [offline, {"ok": 1}, offline]
            async with app.router.lifespan_context(app):
                request = Request({"type": "http", "app": app})
                for connected in (False, True, False):
                    self.assertEqual(db_status(request), {"connected": connected})
                    client.admin.command.assert_called_with("ping")
            client.close.assert_called_once()
