from typing import Literal
from fastapi import APIRouter,Body,Request
from core import TPVisClient

path_router=APIRouter(prefix="/path",tags=["path"])

@path_router.post("/get_path_list")
def get_path_list(request:Request,
        source_id:int=Body(...,ge=1),
        start_time:int=Body(...),
        end_time:int=Body(...),
        path_type:Literal["foremost","shortest"]=Body(...)
    )->dict[str,list[list[list[int]]]]:
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    path_list=tpvis_client.get_temporal_path_list(
        source_id=source_id,
        start_time=start_time,
        end_time=end_time,
        path_type=path_type
    )
    return {"path_list": path_list}

@path_router.post("/get_aggregated_path_list")
def get_aggregated_path_list(request:Request,
        source_id:int=Body(...,ge=1),
        start_time:int=Body(...),
        end_time:int=Body(...),
        path_type:Literal["foremost","shortest"]=Body(...),
        time_interval:int|float=Body(...,gt=0,allow_inf_nan=False,description="Interval in seconds")
    )->dict[str,list[list[list[int|float]]]]:
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    paths=tpvis_client.get_aggregated_path_list(
        source_id=source_id,
        start_time=start_time,
        end_time=end_time,
        path_type=path_type,
        time_interval=time_interval
    )
    return {"aggregated_path_list":paths}
