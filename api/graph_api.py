from typing import Optional
from fastapi import APIRouter,Request
from core import TPVisClient

graph_router=APIRouter(prefix=f"/graph",tags=["graph"])

@graph_router.post("/get_event_list")
def get_event_list(request:Request):
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    event_list=tpvis_client.get_event_list()
    return {
        "event_list":event_list
    }

@graph_router.post("/get_node_list")
def get_node_list(request:Request):
    tpvis_client:TPVisClient=request.app.state.tpvis_client
    node_list=tpvis_client.get_node_list()
    return {
        "node_list":node_list
    }