# Processing troubleshooting

Run commands from `services/analytics` and use the Python interpreter in `.venv/Scripts`. If imports fail, install `requirements.txt` with that interpreter. Do not recreate the environment if it is working.

A partial report exits with status 1, including the intentionally invalid mixed fixture. Inspect the `rejections` array. Correct the source synthetic fixture or omit the invalid row; do not fill in a missing measurement with zero. `duplicate_id` means a previous valid row has the same identifier. `unit_mismatch` and `reference_order` mean the supplied metadata violates the fictional catalog. `decimal_format` means the value is not a correctly formatted decimal string. The `row` field indicates a cross-field or shape error.

Exit 2 means the file was not readable or the file-level structure/limits were violated. Check UTF-8 encoding, extension, header or JSON array format and size. No patient database recovery is needed: this tool never writes to the database.

If the benchmark is slow, use `--rows 1000` for a smaller diagnostic and rerun 10000 after closing unrelated processes. Do not change correctness checks just to obtain a faster result.
