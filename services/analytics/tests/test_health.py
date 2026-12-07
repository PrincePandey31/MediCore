from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "service": "medicore-analytics"}


def test_readiness_scope():
    assert client.get("/ready").json()["scope"] == "process-only"


def test_missing_route():
    assert client.get("/unknown").status_code == 404
