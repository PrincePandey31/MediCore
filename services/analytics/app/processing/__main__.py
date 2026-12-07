import argparse
import json
from pathlib import Path
import sys

from .io import read_report
from .reports import DatasetError


def main() -> int:
    parser = argparse.ArgumentParser(description='Validate synthetic clinical datasets and generate aggregate reports.')
    parser.add_argument('dataset', choices=['appointments', 'labs'])
    parser.add_argument('file', type=Path)
    args = parser.parse_args()
    try:
        report = read_report(args.dataset, args.file)
    except DatasetError as exc:
        print(json.dumps({'error': str(exc)}), file=sys.stderr)
        return 2
    print(json.dumps(report, indent=2, allow_nan=False))
    return 1 if report['rejected_rows'] else 0


if __name__ == '__main__':
    raise SystemExit(main())
