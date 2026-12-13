from pymongo import MongoClient
from pymongo.errors import PyMongoError

class MongoDBManager:
    def __init__(self,port:int=27017):
        self.port=port
        self.connect_db(port=port)

    def connect_db(self,port:int=27017):
        try:
            self.client=MongoClient(f"mongodb://127.0.0.1:{port}/")
            self.db=self.client["TPVis"]
        except PyMongoError as e:
            print(f"MongoDB error: {e}")

    def disconnect_db(self):
        self.client.close()

    def set_dataset_collection(self):
        collection_names=[
            "graph",
            "event",
            "node_attr"
        ]
        existing_collections=self.db.list_collection_names()
        for name in collection_names:
            if name not in existing_collections:
                self.db.create_collection(name)

    def insert_graph_info(self,graph_info:dict):
        """
        graph_info:
        {
            "_id": str (dataset_name),
            "dataset_name": str,
            "n_node": int,
            "n_event": int,
            "n_self_loop": int,
            "n_duplicate_event": int,
            "node_map": list[int]
        }
        """
        try:
            collection=self.db["graph"]
            collection.insert_one(graph_info)
        except PyMongoError as e:
            print(e)

    def insert_event(self,event_list:list[dict]):
        """
        event dict:
        {
            "_id": str ({dataset_name}_{src}|{dst}|{t}),
            "dataset_name": str, 
            "src": int,
            "dst": int,
            "t": int
        }
        """
        try:
            collection=self.db["event"]
            collection.insert_many(event_list,ordered=False) # ordered=False: 중복 _id 있으면 skip
        except PyMongoError as e:
            print(e)

    def insert_node_attr(self,node_attr_list:list[dict]):
        """
        node_attr dict:
        {
            "_id": str ({dataset_name}_{node_id}),
            "dataset_name": str, 
            "node_id": int,
            "attr1": value1 ...
        }
        """
        try:
            collection=self.db["node_attr"]
            collection.insert_many(node_attr_list,ordered=False) # ordered=False: 중복 _id 있으면 skip
        except PyMongoError as e:
            print(e)
