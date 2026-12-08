from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers import transcript

app = FastAPI(title="Member Space Workbench API", version="1.0.0")

# 本地开发时前端跑在别的端口；生产由网关同源代理
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(transcript.router)


@app.get("/healthz")
def healthz() -> dict[str, str]:
    return {"status": "ok"}
