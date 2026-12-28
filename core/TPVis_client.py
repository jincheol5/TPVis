import pandas as pd
from typing import Optional
from graph import TemporalGraph
from module import *
from utils import *

class TPVisClient:
    def __init__(self):
        self.db_manager=None
        self.graph=None

    def open(self):
        self.set_db_manager()
        self.db_manager.set_dataset_collection()
        self.graph=TemporalGraph()

    def set_db_manager(self,port:int=27017):
        self.db_manager=MongoDBManager(port=port)

    def upload_dataset(self,
            dataset_name:str,
            eventstream_df:pd.DataFrame,
            node_attr_df:Optional[pd.DataFrame]
        ):
        # preprocess
        eventstream_df,node_map=DataUtils.preprocess_eventstream_df(eventstream_df=eventstream_df)

        # graph_info
        graph_info={
            "_id":dataset_name,
            "n_node":int(max(eventstream_df["src"].max(),eventstream_df["dst"].max())),
            "n_edge":len(eventstream_df[["src","dst"]].drop_duplicates()),
            "n_event":len(eventstream_df),
            "n_self_loop":int((eventstream_df["src"]==eventstream_df["dst"]).sum()),
            "start_time":int(eventstream_df["t"].min()),
            "end_time":int(eventstream_df["t"].max())
        }
        graph_info["node_map"]=node_map
        self.db_manager.insert_graph_info(graph_info=graph_info)

        # edge_event
        event_list=DataUtils.convert_eventstream_df_to_dict_list(
            eventstream_df=eventstream_df,
            dataset_name=dataset_name
        )
        self.db_manager.insert_event(event_list=event_list)

        # node_attr
        if node_attr_df is not None:
            node_attr_list=DataUtils.convert_node_attr_df_to_dict_list(\
                node_attr_df=node_attr_df,
                node_map=node_map,
                dataset_name=dataset_name
            )
            self.db_manager.insert_node_attr(node_attr_list=node_attr_list)

    def get_all_dataset_name(self)->list[str]:
        return self.db_manager.get_all_dataset_name()

    def set_dataset(self,dataset_name:str):
        datasets=self.db_manager.get_all_dataset_name()
        if dataset_name in datasets:
            graph_info=self.db_manager.get_graph_info(dataset_name=dataset_name)
            event_list=self.db_manager.get_event_list(dataset_name=dataset_name)
            node_attr_list=self.db_manager.get_node_attr_list(dataset_name=dataset_name)
            self.graph.set_dataset(
                dataset_name=dataset_name,
                graph_info=graph_info,
                event_list=event_list,
                node_attr_list=node_attr_list
            )
            return True
        else:
            print(f"There are no dataset in DB: {dataset_name}")
            return False

    def get_graph_info(self):
        """
        "_id" 제외한 graph_info dict 반환
        """
        return {key:value for key,value in self.graph.graph_info.items() if key!="_id"}

    def get_node_list(self)->list[dict]:
        """
        ex:
            [
                {"id": 1, "attr": {"name": "Alice"}},
                {"id": 2, "attr": {"name": "Bob"}},
                {"id": 3, "attr": {}}
            ]
        """
        attrs_by_id={}
        for record in self.graph.node_attr_list or []:
            attrs=record.copy()
            node_id=attrs.pop("node_id")
            attrs_by_id[node_id]=attrs
        return [
            {"id":node_id,"attr":attrs_by_id.get(node_id,{})}
            for node_id in range(1,self.graph.graph_info["n_node"]+1)
        ]

    def get_event_list(self):
        """
        ex:
            [
                [1,2,100],
                [2,3,200],
                [1,2,300]
            ]
        """
        return self.graph.get_event_arr_list()










    def close(self):
        self.db_manager.disconnect_db()
