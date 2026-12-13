import uvicorn
from contextlib import asynccontextmanager
from fastapi import FastAPI
from core import TPVisClient
from api.dataset_api import *


@asynccontextmanager
async def lifespan(app:FastAPI):
    app.state.tpvis_client=TPVisClient()
    await app.state.tpvis_client.open()
    yield  
    await app.state.tpvis_client.close()

app=FastAPI(lifespan=lifespan)
app.include_router(dataset_router)

if __name__=="__main__":
    uvicorn.run("api.run:app",host="127.0.0.1",port=8000,reload=True)