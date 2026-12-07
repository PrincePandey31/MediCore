"""Operational reporting over aggregate-only input from the business API."""
import hmac
import json
import os
import re
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

router = APIRouter()
Count = Annotated[int, Field(ge=0, le=10**12)]
Seconds = Annotated[float, Field(ge=0, le=10**15, allow_inf_nan=False)]


class Snapshot(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    booked: Count
    checked_in: Count
    in_progress: Count
    completed: Count
    cancelled: Count
    no_show: Count
    scheduled_seconds: Seconds
    reserved_seconds: Seconds
    wait_samples: Count
    wait_seconds: Seconds
    lab_orders: Count
    lab_samples: Count
    lab_seconds: Seconds
    registered_patients: Count
    new_patients: Count
    served_patients: Count

    @model_validator(mode="after")
    def consistency(self):
        if self.wait_samples > self.completed + self.in_progress:
            raise ValueError("Invalid wait sample count")
        if self.lab_samples > self.lab_orders:
            raise ValueError("Invalid lab sample count")
        if self.new_patients > self.registered_patients:
            raise ValueError("Invalid population counts")
        if self.served_patients > self.completed + self.in_progress:
            raise ValueError("Invalid served count")
        if self.reserved_seconds > self.scheduled_seconds + 0.001:
            raise ValueError("Reserved time exceeds availability")
        if (not self.wait_samples and self.wait_seconds) or (not self.lab_samples and self.lab_seconds):
            raise ValueError("Duration without samples")
        return self


def mean_minutes(seconds: float, samples: int) -> float | None:
    return round(seconds / samples / 60, 2) if samples else None


def report(s: Snapshot) -> dict:
    statuses = {key.upper(): getattr(s, key) for key in
                ("booked", "checked_in", "in_progress", "completed", "cancelled", "no_show")}
    return {
        "appointments": {"total": sum(statuses.values()), "statuses": statuses,
                         "scheduled_minutes": round(s.scheduled_seconds / 60, 2),
                         "reserved_minutes": round(s.reserved_seconds / 60, 2),
                         "utilization_percent": round(min(100, 100 * s.reserved_seconds / s.scheduled_seconds), 2) if s.scheduled_seconds else None,
                         "wait_samples": s.wait_samples,
                         "wait_missing": s.completed + s.in_progress - s.wait_samples,
                         "mean_wait_minutes": mean_minutes(s.wait_seconds, s.wait_samples)},
        "laboratory": {"orders": s.lab_orders, "turnaround_samples": s.lab_samples,
                       "without_turnaround": s.lab_orders - s.lab_samples,
                       "mean_turnaround_minutes": mean_minutes(s.lab_seconds, s.lab_samples)},
        "population": {"registered_patients": s.registered_patients, "new_patients": s.new_patients,
                       "served_patients": s.served_patients},
    }


@router.post("/internal/v1/operational-report")
async def operational_report(request: Request):
    secret = os.environ.get("ANALYTICS_SERVICE_TOKEN", "")
    if not re.fullmatch(r"[a-f0-9]{64}", secret):
        raise HTTPException(503, "Analytics authentication is not configured")
    supplied = request.headers.get("authorization", "")
    if not hmac.compare_digest(supplied.encode(), f"Bearer {secret}".encode()):
        raise HTTPException(401, "Unauthorized service")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Expected JSON")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 8192:
            raise HTTPException(413, "Report input too large")
        body.extend(chunk)
    try:
        snapshot = Snapshot.model_validate(json.loads(body))
    except (ValueError, ValidationError, RecursionError):
        # Do not return validation input or potentially sensitive field names.
        raise HTTPException(400, "Invalid aggregate snapshot") from None
    return report(snapshot)
