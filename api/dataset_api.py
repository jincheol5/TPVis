import pandas as pd
from typing import Optional
from fastapi import APIRouter,Request
from fastapi import UploadFile,HTTPException
from fastapi import File,Form
from core import TPVisClient
from utils import DataUtils

dataset_router=APIRouter(prefix=f"/dataset",tags=["dataset"])

@dataset_router.post("/upload_dataset")
def upload_dataset(request:Request,
        dataset_name:str=Form(...),
        eventstream:UploadFile=File(...),
        node_attr:Optional[UploadFile]=File(None)
    ):
    tpvis_client:TPVisClient=request.app.state.tpvis_client

    ### check eventstream file
    try:
        eventstream_df=pd.read_csv(
            eventstream.file,
            header=None,
            usecols=[0,1,2],
            names=["src","dst","t"],
            dtype="int64"
        )
    except ValueError:
        raise HTTPException(422,"Invalid eventstream file.")

    ### check node_attr file
    node_attr_df=None
    if node_attr is not None:
        n_node=len(set(eventstream_df["src"]).union(eventstream_df["dst"]))
        if not DataUtils.validate_node_attr(node_attr=node_attr,n_node=n_node):
            raise HTTPException(422,"Invalid node_attr file.")
        node_attr_df=DataUtils.convert_node_attr_to_df(node_attr=node_attr)

    ### upload graph_info to MongoDB
    graph_info={
        "_id":dataset_name,
        "dataset_name":dataset_name,
        "n_node":tpvis_client.graph.n_node,
        "n_event":tpvis_client.graph.n_event,
        "n_self_loop":tpvis_client.graph.n_self_loop,
        "n_duplicate_event":tpvis_client.graph.n_duplicate_event,
        "node_map":tpvis_client.node_map
    }
    tpvis_client.db_manager.insert_graph_info(graph_info=graph_info)

    ### upload eventstream to MongoDB
    event_list=DataUtils.convert_eventstream_df_to_dict_list(eventstream_df=eventstream_df,dataset_name=dataset_name)
    tpvis_client.db_manager.insert_event(event_list=event_list)

    ### upload node_attr to MongoDB
    if node_attr is not None:
        node_attr_list=DataUtils.convert_node_attr_df_to_dict_list(
            node_attr_df=node_attr_df,
            dataset_name=dataset_name
        )
        tpvis_client.db_manager.insert_node_attr(node_attr_list=node_attr_list)

@dataset_router.post("/get_dataset")
def get_dataset(request:Request):
    """
    """