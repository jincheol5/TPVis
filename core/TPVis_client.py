from bisect import bisect_left,bisect_right
from operator import itemgetter
import pandas as pd
from pymongo import timeout
from pymongo.errors import PyMongoError
from typing import Optional,Literal
from graph import TemporalGraph
from module import *
from utils import *

class TPVisClient:
    def __init__(self):
        self.db_manager=None
        self.graph=None

    def open(self,port:int=27017)->bool:
        # Keep the previous connection intact until the new database is usable.
        candidate=MongoDBManager(port=port)
        try:
            with timeout(3):
                candidate.client.admin.command("ping")
                candidate.set_dataset_collection()
        except PyMongoError:
            candidate.disconnect_db()
            return False
        self.close()
        self.db_manager=candidate
        self.graph=TemporalGraph()
        return True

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
        인덱스가 node ID인 속성 목록을 반환한다. 0번은 빈 dict로 둔다.

        ex:
            [
                {},
                {"name": "Alice", "group": "A"},
                {"name": "Bob", "group": "B"},
                {}
            ]
        """
        n_node=self.graph.graph_info["n_node"]
        node_list=[{} for _ in range(n_node+1)]
        for record in self.graph.node_attr_list or []:
            attrs=record.copy()
            node_id=attrs.pop("node_id")
            if 1 <= node_id <= n_node:
                node_list[node_id]=attrs
        return node_list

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

    def get_temporal_path_list(self,
            source_id:int,
            start_time:int,
            end_time:int,
            path_type:Literal["foremost","shortest"]
        )->list[list[list[int]]]:
        """
        start_time <= t <= end_time인 이벤트만 사용한다.
        list index: destination node id
        list element: edge event list
        자기 자신과 padding node(id=0)은 [], 나머지는 edge event list
        ex:
            [
                [],
                [[1, 2, 10]],
                [[1, 3, 40]],
                [[1, 2, 10], [2, 3, 20], [3, 4, 30]],
                [],
            ]
        """
        n_node=self.graph.graph_info["n_node"]
        if not 1<=source_id<=n_node:
            raise ValueError("source_id is outside the selected dataset.")
        if start_time>end_time:
            raise ValueError("start_time must be <= end_time")
        events=self.graph.event_list
        timestamp=itemgetter(2)
        left=bisect_left(events,start_time,key=timestamp)
        right=bisect_right(events,end_time,lo=left,key=timestamp)
        events=events[left:right]

        if path_type=="foremost":
            gamma_table=GraphAlgorithm.compute_foremost_path(events,n_node,source_id)
            history=None
        elif path_type=="shortest":
            gamma_table,history=GraphAlgorithm.compute_shortest_path(
                events,n_node,source_id=source_id
            )
        else:
            raise ValueError(f"Unknown path_type: {path_type}")

        row=gamma_table.tolist()
        paths=[[] for _ in range(n_node+1)]
        for dst,state in enumerate(row):
            if not state[0] or dst==source_id:
                continue
            node,t=dst,state[-1]
            while node!=source_id:
                if history is None:
                    parent=row[node][1]
                    parent_t=row[parent][-1]
                else:
                    parent,parent_t=history[node,t]
                paths[dst].append([parent,node,t])
                node,t=parent,parent_t
            paths[dst].reverse()
        return paths

    def get_aggregated_path_list(self,
            source_id:int,
            start_time:int,
            end_time:int,
            path_type:Literal["foremost","shortest"],
            time_interval:int|float
        )->list[list[list[int|float]]]:
        path_result=self.get_temporal_path_list(
            source_id=source_id,
            start_time=start_time,
            end_time=end_time,
            path_type=path_type
        )
        aggregated_paths=GraphAlgorithm.compute_aggregated_path(
            path_result=path_result,
            start_time=start_time,
            end_time=end_time,
            time_interval=time_interval
        )
        return aggregated_paths

    def close(self):
        if self.db_manager is not None:
            self.db_manager.disconnect_db()
            self.db_manager=None
