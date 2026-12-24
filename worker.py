"""One isolated, time-bounded metadata task. No URL or tokens in process arguments."""
import json
import sys
from pathlib import Path
from urllib.error import HTTPError, URLError

sys.path.append(str(Path(__file__).resolve().parent / "private/tools"))
import playlist


def progress(done, total):
    print(json.dumps([done, total]), flush=True)


if __name__ == "__main__":
    try:
        link = sys.stdin.buffer.readline().decode().strip()
        data = playlist.resolve(link, progress=progress)
        if not data["tracks"]:
            raise ValueError("Empty")
        output = json.dumps(data, ensure_ascii=False).encode()
        if len(output) > 10_000_000:
            raise ValueError("Too large")
        sys.stdout.buffer.write(output + b"\n")
    except HTTPError as e:
        sys.exit(75 if e.code in (502, 503, 504) else 1)
    except (URLError, TimeoutError, ConnectionError):
        sys.exit(75)
    except Exception:
        sys.exit(1)
