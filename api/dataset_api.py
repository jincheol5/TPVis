import pandas as pd
from typing import Optional
from fastapi import APIRouter,Request,Body
from fastapi import UploadFile,HTTPException
from fastapi import File,Form
from core import TPVisClient
from utils import DataUtils

"""
FastAPI에서 return한 값은 자동으로 JSON으로 변환되어 HTTP Response Body에 담겨 UI로 전달된다.
"""

dataset_router=APIRouter(prefix=f"/dataset",tags=["dataset"])

@dataset_router.post("/upload_dataset",status_code=204)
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
        try:
            node_attr_df=DataUtils.convert_node_attr_to_df(node_attr,eventstream_df)
        except ValueError as e:
            raise HTTPException(422,f"Invalid node_attr file. {e}") from e

    ### upload dataset
    tpvis_client.upload_dataset(
        dataset_name=dataset_name,
        eventstream_df=eventstream_df,
        node_attr_df=node_attr_df
    )

@dataset_router.get("/get_all_dataset_name")
def get_all_dataset_name(request:Request):
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    return {
        "all_dataset_name":tpvis_client.get_all_dataset_name()
    }

@dataset_router.post("/set_dataset/{dataset_name}",status_code=204)
def set_dataset(request:Request,dataset_name:str):
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    succeed=tpvis_client.set_dataset(dataset_name=dataset_name)
    if not succeed:
        raise HTTPException(404,"set dataset is failed!")