# Phase 09 — Python clinical data processing

Assessment 05 asks for synthetic laboratory and appointment data processing, metadata validation, missing-value handling, sample input/output, error handling and a correctness or performance benchmark.

The code lives in `services/analytics/app/processing`. `models.py` defines the validation rules, `io.py` reads bounded files, `reports.py` filters records and computes summaries, and `__main__.py` is the command-line entry point. Existing FastAPI health endpoints are unchanged.

## Run locally

From `services/analytics` with the Phase 1 virtual environment:

```powershell
& ./.venv/Scripts/python.exe -m pip install -r requirements.txt
& ./.venv/Scripts/python.exe -m app.processing appointments samples/appointments.csv
& ./.venv/Scripts/python.exe -m app.processing labs samples/labs.json
& ./.venv/Scripts/python.exe -m app.processing labs samples/labs-mixed.json
& ./.venv/Scripts/python.exe -m pytest -q
& ./.venv/Scripts/python.exe -m benchmarks.processing --rows 10000
```

CLI exit codes: 0 = all rows accepted; 1 = partial report with rejected rows; 2 = unreadable, unsupported or malformed dataset (safe JSON error on stderr). No file is silently modified. See `samples/*.expected.json` for sample output.

## Input contract

Appointment columns: `appointment_id`, `provider_id`, `starts_at`, `ends_at`, `status`, `checked_in_at` (optional), `opened_at` (optional). The status values mirror the backend enum. Attendance timestamps are optional historical observations, and an opened timestamp requires a check-in timestamp. Time values require an explicit UTC offset or Z.

Lab columns: `order_id`, `test_code`, `value`, `unit`, `reference_low` (optional), `reference_high` (optional), `ordered_at`, `recorded_at`. All decimal values must be strings in JSON. `DEMO-A` uses `arb.u.`; `DEMO-B` uses `count`. Both are fictional. Each order can contribute one result.

IDs must begin `DEMO-`. JSON may omit optional fields or use null, while CSV includes all columns with blank optional fields. Unknown fields are rejected. A CSV header mismatch is a dataset error. A missing cell is a row error. Row numbers count logical data records (not physical lines).

## Demonstration

The appointment fixture has four accepted records, two measured waits of 10 and 20 minutes, and an average wait of 15 minutes. The clean laboratory fixture has two accepted rows and an average turnaround of 90 minutes. The mixed lab fixture contains the same two valid rows and four rejected rows (duplicate ID, incorrect unit, missing value and reversed reference range). This is a deterministic example, not a clinical inference.

Run the tests and benchmark locally, save their actual output and explain why a missing measurement does not mean zero. The tests cover format failures, limits, precision, time zones, duplicate IDs, missing fields and redaction of source values. The file reader is local-only; no public upload endpoint is introduced in this phase.

See [architecture](../architecture/clinical-processing.md) for boundaries and limitations.
