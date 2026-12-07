from fastapi import FastAPI
from pydantic import BaseModel

from .operational import router as operational_router

app = FastAPI(title="MediCore Analytics", version="0.1.0")


app.include_router(operational_router)


class ServiceStatus(BaseModel):
    status: str
    service: str = "medicore-analytics"


@app.get("/health", response_model=ServiceStatus)
def health() -> ServiceStatus:
    return ServiceStatus(status="healthy")


@app.get("/ready")
def readiness() -> dict[str, str]:
    # No external dependencies exist in the foundation phase.
    return {"status": "ready", "service": "medicore-analytics", "scope": "process-only"}
