import argparse
import json
import platform
import time

from app.processing.reports import MAX_ROWS, summarize, validate_rows


def rows(kind, count):
    for number in range(count):
        if kind == 'appointments':
            yield {'appointment_id': f'DEMO-APT-{number}', 'provider_id': f'DEMO-DOC-{number}',
                   'starts_at': '2026-12-15T09:00:00+05:30', 'ends_at': '2026-12-15T09:30:00+05:30',
                   'status': 'COMPLETED', 'checked_in_at': '2026-12-15T09:00:00+05:30',
                   'opened_at': '2026-12-15T09:10:00+05:30'}
        else:
            yield {'order_id': f'DEMO-LAB-{number}', 'test_code': 'DEMO-A', 'value': '12.345678',
                   'unit': 'arb.u.', 'ordered_at': '2026-12-15T09:00:00+05:30',
                   'recorded_at': '2026-12-15T10:00:00+05:30'}


def main():
    parser = argparse.ArgumentParser(description='Measure in-memory validation and aggregate report generation')
    parser.add_argument('--rows', type=int, default=10000)
    args = parser.parse_args()
    if not 1 <= args.rows <= MAX_ROWS:
        parser.error(f'rows must be between 1 and {MAX_ROWS}')
    results = []
    for kind in ('appointments', 'labs'):
        started = time.perf_counter()
        report = summarize(validate_rows(kind, rows(kind, args.rows)))
        duration = time.perf_counter() - started
        metric = 'mean_wait_minutes' if kind == 'appointments' else 'mean_turnaround_minutes'
        expected = 10 if kind == 'appointments' else 60
        if report['accepted_rows'] != args.rows or report['rejected_rows'] != 0 or report['metrics'][metric] != expected:
            raise RuntimeError('Benchmark correctness check failed')
        results.append({'dataset': kind, 'rows': args.rows, 'seconds': round(duration, 6),
                        'rows_per_second': round(args.rows / duration), 'correctness': 'passed'})
    print(json.dumps({'python': platform.python_version(), 'platform': platform.system(),
                      'scope': 'row generation, validation and aggregation; excludes file I/O', 'results': results}, indent=2))


if __name__ == '__main__':
    main()
