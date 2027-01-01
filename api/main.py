import uvicorn
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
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
    app.state.tpvis_client.open()
    try:
        yield
    finally:
        app.state.tpvis_client.close()

app=FastAPI(lifespan=lifespan)
app.include_router(dataset_router)
app.include_router(graph_router)
app.include_router(path_router)

@app.get("/db/status")
def db_status(request:Request):
    return {"connected": request.app.state.tpvis_client.db_manager.is_connected()}

ui_dir_path=Path(__file__).resolve().parents[1]/"ui" # api/main.py 파일의 위치를 기준으로 ui 디렉터리의 절대 경로 지정
app.mount("/ui",StaticFiles(directory=ui_dir_path),name="ui")

@app.get("/",include_in_schema=False)
def serve_ui():
    return FileResponse(ui_dir_path/"index.html")

if __name__=="__main__":
    uvicorn.run("api.main:app",host="127.0.0.1",port=8000,reload=True)
