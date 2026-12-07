from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Literal

from pydantic import ValidationError

from .models import APPOINTMENT_STATUSES, TEST_UNITS, AppointmentRow, LabRow

Dataset = Literal['appointments', 'labs']
MAX_ROWS = 50_000
MODELS = {'appointments': AppointmentRow, 'labs': LabRow}
OPTIONAL_FIELDS = {
    'appointments': {'checked_in_at', 'opened_at'},
    'labs': {'reference_low', 'reference_high'},
}


class DatasetError(ValueError):
    """A safe, dataset-level error; never include source values."""


@dataclass
class Batch:
    dataset: Dataset
    accepted: list[AppointmentRow | LabRow]
    rejected: list[dict]


def validate_rows(dataset: Dataset, rows: Iterable[object]) -> Batch:
    if dataset not in MODELS:
        raise DatasetError('Unsupported dataset')
    model = MODELS[dataset]
    seen = set()
    batch = Batch(dataset, [], [])
    for number, row in enumerate(rows, 1):
        if number > MAX_ROWS:
            raise DatasetError('Dataset exceeds row limit')
        if not isinstance(row, dict) or None in row:
            batch.rejected.append({'row': number, 'issues': [{'field': 'row', 'code': 'invalid_shape'}]})
            continue
        cleaned = dict(row)
        for name in OPTIONAL_FIELDS[dataset]:
            if cleaned.get(name) == '':
                cleaned[name] = None
        try:
            item = model.model_validate(cleaned)
        except ValidationError as exc:
            issues = []
            for error in exc.errors(include_input=False, include_context=False, include_url=False):
                field = error['loc'][0] if error['loc'] else 'row'
                # Unknown keys may contain sensitive text, so never echo them.
                issues.append({'field': field if field in model.model_fields else 'row', 'code': error['type']})
            batch.rejected.append({'row': number, 'issues': issues})
            continue
        key = item.appointment_id if isinstance(item, AppointmentRow) else item.order_id
        if key in seen:
            batch.rejected.append({'row': number, 'issues': [{'field': 'row', 'code': 'duplicate_id'}]})
            continue
        seen.add(key)
        batch.accepted.append(item)
    return batch


def mean_minutes(total_seconds: float, count: int) -> float | None:
    return round(total_seconds / count / 60, 2) if count else None


def summarize(batch: Batch) -> dict:
    report = {'dataset': batch.dataset, 'input_rows': len(batch.accepted) + len(batch.rejected),
              'accepted_rows': len(batch.accepted), 'rejected_rows': len(batch.rejected)}
    if batch.dataset == 'appointments':
        statuses = Counter()
        wait_seconds = 0.0
        wait_count = 0
        for item in batch.accepted:
            assert isinstance(item, AppointmentRow)
            statuses[item.status] += 1
            if item.opened_at is not None and item.checked_in_at is not None:
                wait_seconds += (item.opened_at - item.checked_in_at).total_seconds()
                wait_count += 1
        report['metrics'] = {'status_counts': {s: statuses[s] for s in APPOINTMENT_STATUSES},
                             'wait_time_samples': wait_count,
                             'mean_wait_minutes': mean_minutes(wait_seconds, wait_count)}
    else:
        counts = Counter()
        turnaround = 0.0
        missing = 0
        for item in batch.accepted:
            assert isinstance(item, LabRow)
            counts[item.test_code] += 1
            turnaround += (item.recorded_at - item.ordered_at).total_seconds()
            missing += item.reference_low is None
        report['metrics'] = {'test_counts': {code: counts[code] for code in TEST_UNITS},
                             'turnaround_samples': len(batch.accepted),
                             'mean_turnaround_minutes': mean_minutes(turnaround, len(batch.accepted)),
                             'missing_reference_pairs': missing}
    report['rejections'] = batch.rejected
    return report
