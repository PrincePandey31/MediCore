"""Measure aggregate report computation, excluding HTTP and database queries."""
import json
from pathlib import Path
from time import perf_counter
from app.operational import Snapshot, report


def main():
    data = json.loads((Path(__file__).parents[1] / "samples/operations.json").read_text())
    runs = 10000
    start = perf_counter()
    for _ in range(runs):
        result = report(Snapshot.model_validate(data))
        assert result["appointments"]["utilization_percent"] == 25
        assert result["laboratory"]["mean_turnaround_minutes"] == 90
    elapsed = perf_counter() - start
    print(json.dumps({"reports": runs, "seconds": round(elapsed, 4), "reports_per_second": round(runs/elapsed), "scope": "aggregate computation only"}))

if __name__ == "__main__":
    main()
