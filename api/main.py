import uvicorn
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, Body, Depends, HTTPException
from threading import Lock
from core import TPVisClient
from api.dataset_api import *
from api.graph_api import *
from api.path_api import *

"""
UI, API 서버 실행:
    uvicorn api.main:app --reload

UI 접속: 
    http://127.0.0.1:8000/

API 문서:
    http://127.0.0.1:8000/docs
"""

@asynccontextmanager
async def lifespan(app:FastAPI):
    app.state.tpvis_client=TPVisClient()
    app.state.db_lock=Lock()
    try:
        yield
    finally:
        app.state.tpvis_client.close()

def require_database(request:Request):
    if request.app.state.tpvis_client.db_manager is None:
        raise HTTPException(503,"Connect to a database first.")

app=FastAPI(lifespan=lifespan)
for router in (dataset_router,graph_router,path_router):
    app.include_router(router,dependencies=[Depends(require_database)])

@app.post("/db/connect")
def db_connect(request:Request,port:int=Body(...,embed=True,ge=1,le=65535,strict=True)):
    state=request.app.state
    with state.db_lock:
        connected=state.tpvis_client.open(port)
    return {"connected":connected,"port":port}

@app.get("/db/status")
def db_status(request:Request):
    manager=request.app.state.tpvis_client.db_manager
    if manager is None:
        return {"connected":False,"port":None}
    return {"connected":manager.is_connected(),"port":manager.port}

ui_dir_path=Path(__file__).resolve().parents[1]/"ui" # api/main.py 파일의 위치를 기준으로 ui 디렉터리의 절대 경로 지정
app.mount("/ui",StaticFiles(directory=ui_dir_path),name="ui")

@app.get("/",include_in_schema=False)
def serve_ui():
    return FileResponse(ui_dir_path/"index.html")

if __name__=="__main__":
    uvicorn.run("api.main:app",host="127.0.0.1",port=8000,reload=True)
