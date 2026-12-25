"""Print anonymous daily aggregate metrics from a SongPort SQLite database."""
import sys
from pathlib import Path
from jobs import Jobs


def main():
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('runtime')
    days = int(sys.argv[2]) if len(sys.argv) > 2 else 14
    db_file = folder / 'tasks.sqlite3'
    if not db_file.exists():
        raise SystemExit(f'No database found at {db_file}')
    jobs = Jobs(folder, browser=False)
    try:
        data = jobs.summary(days)
    finally:
        jobs.db.close()
    print(f'=== SongPort Anonymous Metrics ({folder}, last {data["days"]} days) ===')
    if not data['totals']:
        print('No events recorded yet.')
        return
    print('\nTotals:')
    for event, count in sorted(data['totals'].items(), key=lambda kv: (-kv[1], kv[0])):
        print(f'  {event:24s} {count}')
    print('\nDaily:')
    for row in data['daily']:
        items = ', '.join(f'{k}={v}' for k, v in sorted(row['events'].items()))
        print(f'  {row["day"]}: {items}')


if __name__ == '__main__':
    main()
