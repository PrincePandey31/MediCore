from decimal import Decimal
import json
from pathlib import Path
import subprocess
import sys

import pytest

from app.processing.io import read_report
from app.processing.reports import DatasetError, summarize, validate_rows

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ROOT / 'samples'


def lab(**changes):
    row = {'order_id': 'DEMO-LAB-1', 'test_code': 'DEMO-A', 'value': '12.345678', 'unit': 'arb.u.',
           'reference_low': '10', 'reference_high': '20', 'ordered_at': '2026-12-15T09:00:00+05:30',
           'recorded_at': '2026-12-15T04:30:00Z'}
    return row | changes


def appointment(**changes):
    row = {'appointment_id': 'DEMO-APT-1', 'provider_id': 'DEMO-DOC-1', 'status': 'COMPLETED',
           'starts_at': '2026-12-15T09:00:00+05:30', 'ends_at': '2026-12-15T09:30:00+05:30',
           'checked_in_at': '2026-12-15T03:25:00Z', 'opened_at': '2026-12-15T09:05:00+05:30'}
    return row | changes


def test_sample_reports():
    a = read_report('appointments', SAMPLES / 'appointments.csv')
    assert (a['accepted_rows'], a['metrics']['mean_wait_minutes'], a['metrics']['wait_time_samples']) == (4, 15, 2)
    assert a['metrics']['status_counts']['NO_SHOW'] == 1
    b = read_report('labs', SAMPLES / 'labs.json')
    assert (b['accepted_rows'], b['metrics']['mean_turnaround_minutes'], b['metrics']['missing_reference_pairs']) == (2, 90, 1)


def test_decimal_and_utc_preserved():
    batch = validate_rows('labs', [lab()])
    assert batch.accepted[0].value == Decimal('12.345678')
    assert batch.accepted[0].ordered_at.isoformat() == '2026-12-15T03:30:00+00:00'
    assert summarize(batch)['metrics']['mean_turnaround_minutes'] == 60


@pytest.mark.parametrize('changes', [
    {'unit': 'count'}, {'value': 'NaN'}, {'value': 1.2}, {'value': '1.1234567'},
    {'reference_low': '21'}, {'reference_high': None}, {'value': None},
    {'recorded_at': '2026-12-15T03:00:00Z'}, {'ordered_at': '2026-12-15T09:00:00'},
    {'ordered_at': '2026-12-15T09:00:00+00:99'}, {'order_id': 'real-id'}, {'test_code': 'UNKNOWN'},
])
def test_invalid_lab_rows(changes):
    assert len(validate_rows('labs', [lab(**changes)]).rejected) == 1


@pytest.mark.parametrize('changes', [
    {'ends_at': '2026-12-15T03:00:00Z'}, {'opened_at': '2026-12-15T03:00:00Z'},
    {'status': 'NO_SHOW'}, {'status': 'UNKNOWN'}, {'checked_in_at': None},
])
def test_invalid_appointments(changes):
    assert len(validate_rows('appointments', [appointment(**changes)]).rejected) == 1


def test_missing_optional_measurement_is_not_zero():
    report = summarize(validate_rows('appointments', [appointment(checked_in_at=None, opened_at=None)]))
    assert report['accepted_rows'] == 1
    assert report['metrics']['mean_wait_minutes'] is None
    assert report['metrics']['wait_time_samples'] == 0


def test_duplicate_keeps_first_valid_row():
    report = summarize(validate_rows('labs', [lab(value=None), lab(), lab(value='13')]))
    assert report['accepted_rows'] == 1
    assert report['rejections'][1] == {'row': 3, 'issues': [{'field': 'row', 'code': 'duplicate_id'}]}


def test_unknown_field_and_values_are_not_echoed():
    result = summarize(validate_rows('labs', [lab(**{'PRIVATE_VALUE': 'secret', 'value': 'secret'})]))
    assert 'secret' not in json.dumps(result)
    assert 'PRIVATE_VALUE' not in json.dumps(result)


@pytest.mark.parametrize('content', ['{', '{}', '[{"a":1,"a":2}]', '[NaN]'])
def test_invalid_json_file(tmp_path, content):
    file = tmp_path / 'bad.json'
    file.write_text(content, encoding='utf-8')
    with pytest.raises(DatasetError):
        read_report('labs', file)


def test_invalid_csv_header(tmp_path):
    file = tmp_path / 'bad.csv'
    file.write_text('order_id,order_id\nDEMO-1,DEMO-2\n', encoding='utf-8')
    with pytest.raises(DatasetError):
        read_report('labs', file)


def test_truncated_csv_row(tmp_path):
    file = tmp_path / 'bad.csv'
    header = (SAMPLES / 'appointments.csv').read_text().splitlines()[0]
    file.write_text(header + '\nDEMO-A,DEMO-B\n', encoding='utf-8')
    assert read_report('appointments', file)['rejected_rows'] == 1


def test_limits(tmp_path, monkeypatch):
    monkeypatch.setattr('app.processing.reports.MAX_ROWS', 1)
    with pytest.raises(DatasetError):
        validate_rows('labs', [lab(), lab()])
    monkeypatch.setattr('app.processing.io.MAX_BYTES', 1)
    with pytest.raises(DatasetError):
        read_report('labs', SAMPLES / 'labs.json')


def test_empty_report():
    report = summarize(validate_rows('labs', []))
    assert report['input_rows'] == 0
    assert report['metrics']['mean_turnaround_minutes'] is None


@pytest.mark.parametrize('filename,code', [('labs.json', 0), ('labs-mixed.json', 1), ('missing.json', 2)])
def test_cli_exit_codes(filename, code):
    run = subprocess.run([sys.executable, '-m', 'app.processing', 'labs', str(SAMPLES / filename)],
                         cwd=ROOT, capture_output=True, text=True, check=False)
    assert run.returncode == code
    payload = json.loads(run.stderr if code == 2 else run.stdout)
    if code == 1:
        assert (payload['accepted_rows'], payload['rejected_rows']) == (2, 4)
        assert [row['issues'][0]['code'] for row in payload['rejections']] == [
            'duplicate_id', 'unit_mismatch', 'decimal_format', 'reference_order']
