import csv
import io
import json
from pathlib import Path

from .reports import Dataset, DatasetError, MAX_ROWS, MODELS, validate_rows, summarize

MAX_BYTES = 16 * 1024 * 1024


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise DatasetError('JSON contains a duplicate object key')
        result[key] = value
    return result


def reject_constant(_value):
    raise DatasetError('JSON contains a nonstandard numeric constant')


def read_report(dataset: Dataset, path: Path) -> dict:
    if dataset not in MODELS:
        raise DatasetError('Unsupported dataset')
    if path.suffix.lower() not in ('.csv', '.json'):
        raise DatasetError('Expected CSV or JSON file')
    try:
        with path.open('rb') as source:
            raw = source.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise DatasetError('Dataset exceeds file size limit')
        text = raw.decode('utf-8-sig')
        if path.suffix.lower() == '.json':
            rows = json.loads(text, object_pairs_hook=unique_object, parse_constant=reject_constant)
            if not isinstance(rows, list):
                raise DatasetError('JSON must contain an array of rows')
            if len(rows) > MAX_ROWS:
                raise DatasetError('Dataset exceeds row limit')
        else:
            reader = csv.DictReader(io.StringIO(text, newline=''), strict=True)
            fields = reader.fieldnames or []
            expected = set(MODELS[dataset].model_fields)
            if set(fields) != expected or len(fields) != len(expected):
                raise DatasetError('CSV header does not match dataset schema')
            rows = (row if None not in row.values() else None for row in reader)
        return summarize(validate_rows(dataset, rows))
    except DatasetError:
        raise
    except (OSError, ValueError, csv.Error, RecursionError) as exc:
        raise DatasetError('Could not read dataset; check file format and encoding') from exc
