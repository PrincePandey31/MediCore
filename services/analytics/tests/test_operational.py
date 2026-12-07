import os
from pathlib import Path
import json

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.operational import Snapshot, report

client = TestClient(app)
TOKEN = "a" * 64
HEADERS = {"Authorization": f"Bearer {TOKEN}"}
URL = "/internal/v1/operational-report"
SAMPLE = json.loads((Path(__file__).parents[1] / "samples/operations.json").read_text())

@pytest.fixture(autouse=True)
def token(monkeypatch):
    monkeypatch.setenv("ANALYTICS_SERVICE_TOKEN", TOKEN)


def test_sample():
    response = client.post(URL, json=SAMPLE, headers=HEADERS)
    assert response.status_code == 200
    result = response.json()
    assert result["appointments"]["total"] == 4
    assert result["appointments"]["utilization_percent"] == 25
    assert result["appointments"]["mean_wait_minutes"] == 15
    assert result["laboratory"]["mean_turnaround_minutes"] == 90
    assert result["population"] == {"registered_patients": 5, "new_patients": 2, "served_patients": 2}


def test_zero_denominators():
    result = report(Snapshot.model_validate(dict.fromkeys(SAMPLE, 0)))
    assert result["appointments"]["utilization_percent"] is None
    assert result["appointments"]["mean_wait_minutes"] is None
    assert result["laboratory"]["mean_turnaround_minutes"] is None

@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer wrong"}])
def test_unauthorized(headers):
    assert client.post(URL, json=SAMPLE, headers=headers).status_code == 401


def test_unconfigured(monkeypatch):
    monkeypatch.delenv("ANALYTICS_SERVICE_TOKEN")
    assert client.post(URL, json=SAMPLE, headers=HEADERS).status_code == 503

@pytest.mark.parametrize("patch", [{"booked": -1}, {"completed": 1.5}, {"wait_samples": 3}, {"lab_samples": 4}, {"reserved_seconds": 999999}, {"new_patients": 6}, {"served_patients": 3}, {"wait_samples": 0}, {"lab_seconds": "600"}, {"private-name": "sensitive"}])
def test_invalid_snapshot(patch):
    response = client.post(URL, json={**SAMPLE, **patch}, headers=HEADERS)
    assert response.status_code == 400
    assert response.json() == {"detail": "Invalid aggregate snapshot"}


def test_malformed():
    assert client.post(URL, content=b"{bad", headers={**HEADERS, "Content-Type":"application/json"}).status_code == 400


def test_oversize():
    assert client.post(URL, content=b" "*8193, headers={**HEADERS,"Content-Type":"application/json"}).status_code == 413


def test_wrong_media():
    assert client.post(URL, content="plain", headers=HEADERS).status_code == 415
