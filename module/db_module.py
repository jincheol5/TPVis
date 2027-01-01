import pandas as pd
from pymongo import MongoClient, timeout
from pymongo.errors import PyMongoError

class MongoDBManager:
    def __init__(self,port:int=27017):
        self.port=port
        self.connect_db(port=port)

    def connect_db(self,port:int=27017):
        """
        MongoClient는 DB 연결에 성공하지 않아도 객체 생성이 가능
        """
        try:
            self.client=MongoClient(f"mongodb://127.0.0.1:{port}/")
            self.db=self.client["TPVis"]
        except PyMongoError as e:
            print(f"MongoDB error: {e}")

    def disconnect_db(self):
        self.client.close()

    def is_connected(self)->bool:
        try:
            with timeout(2):
                self.client.admin.command("ping")
            return True
        except PyMongoError:
            return False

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
            "n_edge": int,
            "n_event": int,
            "n_self_loop": int,
            "start_time": int,
            "end_time": int,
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

    def get_all_dataset_name(self):
        """
        """
        try:
            return self.db["graph"].distinct("_id")
        except PyMongoError as e:
            print(e)
            return None

    def get_graph_info(self,dataset_name:str):
        """
        """
        data=None
        try:
            collection=self.db["graph"]
            data=collection.find_one({"_id":dataset_name})
        except PyMongoError as e:
            print(e)
        return data

    def get_event_list(self,dataset_name:str)->list[tuple]|None:
        """
        시간순으로 정렬된 (src, dst, t) 튜플 리스트 반환
        """
        data=None
        try:
            collection=self.db["event"]
            cursor=collection.find(
                {"dataset_name":dataset_name},
                {"_id":0,"src": 1,"dst":1,"t":1}
            ).sort("t",1)
            data=[(d["src"],d["dst"],d["t"]) for d in cursor]
        except PyMongoError as e:
            print(e)
        return data

    def get_node_attr_list(self,dataset_name:str)->list[dict]|None:
        try:
            collection=self.db["node_attr"]
            return list(collection.find(
                {"dataset_name":dataset_name},
                {"_id":0,"dataset_name":0}
            ).sort("node_id",1))
        except PyMongoError as e:
            print(e)
            return None
