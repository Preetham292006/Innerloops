from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import llm
from routers import profile, sessions, starters

app = FastAPI(title="innerlooop backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(sessions.router, prefix="/sessions", tags=["sessions"])
app.include_router(starters.router, prefix="/starters", tags=["starters"])
app.include_router(profile.router, prefix="/profile", tags=["profile"])


@app.get("/health")
def health():
    status = llm.get_model_status()
    overall = "ok" if status.get("service_available") and status.get("chat_model_available") and status.get("embed_model_available") else "degraded"
    return {
        "status": overall,
        "ollama": status,
    }
