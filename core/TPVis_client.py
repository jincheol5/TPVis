import pandas as pd
from graph import TemporalGraph
from module import *
from utils import *

class TPVisClient:
    def __init__(self):
        self.db_manager=None
        self.dataset_name=None
        self.graph=None
        self.node_map=None

    def open(self):
        self.set_db_manager()
        self.db_manager.set_dataset_collection()
        self.graph=TemporalGraph()

    def set_db_manager(self,port:int=27017):
        self.db_manager=MongoDBManager(port=port)

    def set_graph(self,
            dataset_name:str,
            eventstream_df:pd.DataFrame
        ):
        eventstream_df,node_map=DataUtils.preprocess_eventstream_df(graph_eventstream_dfdf=eventstream_df)
        self.dataset_name=dataset_name
        self.graph.set_eventstream_df(eventstream_df=eventstream_df)
        self.node_map=node_map

    def close(self):
        self.db_manager.disconnect_db()