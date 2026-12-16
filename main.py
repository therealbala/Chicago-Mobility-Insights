
import requests
import json
import threading
import os
import random
import time

from pathlib import Path
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from queue import Queue

DATASETS = (
    {
        "name": "Taxi Trips (2024-)",
        "api": "https://data.cityofchicago.org/resource/ajtu-isnz.json",
        "start": date(2024, 1, 1),
        "end": None,
    },
)
BASE_DIR = Path(__file__).resolve().parent
CONFIG_FILE = BASE_DIR / "config.json"
queue = Queue()
request_lock = threading.Lock()
failure_lock = threading.Lock()
failures = []
next_request_at = 0.0
progress = None
REQUEST_INTERVAL = 0.5
MAX_REQUEST_ATTEMPTS = 6
PAGE_SIZE = 50000


class DownloadProgress:
    def __init__(self, total):
        self.total = total
        self.completed = 0
        self.records = 0
        self.failed = 0
        self.skipped = 0
        self.active = {}
        self.last_active = ""
        self.lock = threading.Lock()

    def start(self, day):
        with self.lock:
            self.active[day] = f"{day} starting"
            self.last_active = day
            self._render()

    def page(self, day, page_number, page_records):
        with self.lock:
            self.records += page_records
            self.active[day] = f"{day} page {page_number}"
            self.last_active = day
            self._render()

    def complete(self, day, failed=False, skipped=False):
        with self.lock:
            self.completed += 1
            self.failed += int(failed)
            self.skipped += int(skipped)
            self.active.pop(day, None)
            if self.last_active == day:
                self.last_active = next(iter(self.active), "")
            self._render()

    def message(self, text):
        with self.lock:
            print(f"\n{text}")
            self._render()

    def _render(self):
        ratio = self.completed / self.total if self.total else 1
        width = 24
        filled = int(width * ratio)
        bar = "#" * filled + "-" * (width - filled)
        active = self.active.get(self.last_active, "")
        status = f" | {active}" if active else ""
        line = (
            f"\r[{bar}] {self.completed}/{self.total} days"
            f" | {self.records:,} records | {self.skipped} skipped"
            f" | {self.failed} failed{status}"
        )
        print(line.ljust(120), end="", flush=True)
        if self.completed >= self.total:
            print()


def load_config():
    default = {
        "format": "parquet",
        "start_date": "2024-01-01",
        "threads": 2,
        "output_dir": None,
    }

    config = default.copy()
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            loaded = json.load(f)
        if not isinstance(loaded, dict):
            raise ValueError("config.json must contain a JSON object.")
        config.update(loaded)

    format_value = (
        os.getenv("DOWNLOAD_FORMAT")
        or config.get("download_format")
        or config.get("output_format")
        or config.get("format")
        or "parquet"
    )

    aliases = {
        "json(pretty)": "pretty",
        "json-pretty": "pretty",
        "jsonpretty": "pretty",
        "pretty-json": "pretty",
        "pretty": "pretty",
        "json": "json",
        "compact": "json",
        "compact-json": "json",
        "parquet": "parquet",
    }
    normalized = str(format_value).strip().lower()
    normalized = normalized.replace("_", "-").replace(" ", "-")
    if normalized not in aliases:
        raise ValueError(
            "Unsupported download format. Use 'json(pretty)', 'json', or 'parquet'."
        )

    config["format"] = aliases[normalized]
    config["start_date"] = date.fromisoformat(str(config["start_date"]))
    config["threads"] = int(config["threads"])
    if config["threads"] < 1:
        raise ValueError("threads must be at least 1.")

    return config


CONFIG = load_config()
OUTPUT_FORMAT = CONFIG["format"]

if not CONFIG["output_dir"]:
    raise ValueError("config.json must define a non-empty 'output_dir'.")
FOLDER = Path(CONFIG["output_dir"])
if not FOLDER.is_absolute():
    FOLDER = BASE_DIR / FOLDER

START_DATE = CONFIG["start_date"]
THREADS = CONFIG["threads"]
FOLDER.mkdir(parents=True, exist_ok=True)


def save_records(records, file):
    file.parent.mkdir(parents=True, exist_ok=True)

    if OUTPUT_FORMAT == "parquet":
        if not records:
            return
        import pyarrow as pa
        import pyarrow.parquet as pq

        table = pa.Table.from_pylist(records)
        pq.write_table(
            table,
            file,
            compression="zstd",
            compression_level=3,
        )
    elif OUTPUT_FORMAT == "pretty":
        with open(file, "w", encoding="utf-8") as f:
            json.dump(records, f, indent=4, ensure_ascii=False)
    else:
        with open(file, "w", encoding="utf-8") as f:
            json.dump(
                records,
                f,
                separators=(",", ":"),
                ensure_ascii=False,
            )


def request_with_retry(url, params):
    global next_request_at

    for attempt in range(MAX_REQUEST_ATTEMPTS):
        with request_lock:
            wait = next_request_at - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            next_request_at = time.monotonic() + REQUEST_INTERVAL

        try:
            response = requests.get(url, params=params, timeout=120)
        except requests.RequestException:
            if attempt == MAX_REQUEST_ATTEMPTS - 1:
                raise
            time.sleep(min(2 ** attempt + random.random(), 60))
            continue

        if response.status_code not in {429, 500, 502, 503, 504}:
            response.raise_for_status()
            return response

        if attempt == MAX_REQUEST_ATTEMPTS - 1:
            response.raise_for_status()

        retry_after = response.headers.get("Retry-After")
        response.close()
        delay = min(2 ** attempt + random.random(), 60)
        if retry_after:
            try:
                delay = min(max(float(retry_after), 0), 300)
            except ValueError:
                try:
                    retry_at = parsedate_to_datetime(retry_after)
                    if retry_at.tzinfo is None:
                        retry_at = retry_at.replace(tzinfo=timezone.utc)
                    delay = min(
                        max((retry_at - datetime.now(timezone.utc)).total_seconds(), 0),
                        300,
                    )
                except (TypeError, ValueError, OverflowError):
                    pass
        message = (
            f"HTTP {response.status_code} from data portal; "
            f"retrying in {delay:.1f}s ({attempt + 1}/{MAX_REQUEST_ATTEMPTS - 1})"
        )
        if progress is None:
            print(message)
        else:
            progress.message(message)
        time.sleep(delay)


def records_from_response(payload):
    if isinstance(payload, list):
        return payload
    if not isinstance(payload, dict):
        raise ValueError("The data portal returned an invalid query response.")

    columns = payload.get("columns", [])
    for key in ("data", "rows", "results"):
        rows = payload.get(key)
        if isinstance(rows, dict):
            return records_from_response(rows)
        if not isinstance(rows, list):
            continue
        if not rows or isinstance(rows[0], dict):
            return rows
        names = [
            column.get("fieldName", column.get("name"))
            if isinstance(column, dict)
            else column
            for column in columns
        ]
        if names and all(isinstance(row, list) for row in rows):
            return [dict(zip(names, row)) for row in rows]

    raise ValueError(
        "The data portal query response did not contain readable records."
    )


def fetch_day_records(url, where, on_page=None):
    records = []
    page_number = 0
    offset = 0

    while True:
        response = request_with_retry(url, {
            "$where": where,
            "$limit": PAGE_SIZE,
            "$order": "trip_id",
            "$offset": offset,
        })
        page = records_from_response(response.json())

        records.extend(page)
        page_number += 1
        if on_page:
            on_page(page_number, len(page))
        if len(page) < PAGE_SIZE:
            return records
        offset += PAGE_SIZE

        page_number += 1


def download(progress_bar):

    while True:
        day = queue.get()

        if day is None:
            queue.task_done()
            break

        try:
            progress_bar.start(day)
            folder = FOLDER / str(day.year) / f"{day.month:02d}"
            folder.mkdir(parents=True, exist_ok=True)

            suffix = ".parquet" if OUTPUT_FORMAT == "parquet" else ".json"
            file = folder / f"{day}{suffix}"

            if file.exists():
                progress_bar.complete(day, skipped=True)
                continue

            next_day = day + timedelta(days=1)

            where = (
                f"trip_start_timestamp >= '{day}T00:00:00' "
                f"AND trip_start_timestamp < '{next_day}T00:00:00'"
            )

            dataset = next(
                source for source in DATASETS
                if source["start"] <= day
                and (source["end"] is None or day <= source["end"])
            )
            data = fetch_day_records(
                dataset["api"],
                where,
                on_page=lambda page, count: progress_bar.page(day, page, count),
            )
            save_records(data, file)

        except Exception as e:
            progress_bar.message(f"Error {day}: {e}")
            with failure_lock:
                failures.append((day, str(e)))
            progress_bar.complete(day, failed=True)
        else:
            progress_bar.complete(day)

        finally:
            queue.task_done()


def main():
    global progress

    latest_dates = []

    for dataset in DATASETS:
        if dataset["end"] is not None:
            latest_dates.append(dataset["end"])
            continue

        response = request_with_retry(
            dataset["api"],
            {"$select": "max(trip_start_timestamp) AS latest"},
        )
        latest_rows = records_from_response(response.json())
        latest_dates.append(
            date.fromisoformat(latest_rows[0]["latest"][:10])
        )

    latest = max(latest_dates)
                        
    days = []
    day = START_DATE
    while day <= latest:
        days.append(day)
        day += timedelta(days=1)

    progress_bar = DownloadProgress(len(days))
    progress = progress_bar
    for day in days:
        queue.put(day)

    workers = []

    worker_count = min(THREADS, 400)
    if THREADS > worker_count:
        progress_bar.message(
            f"Limiting downloader workers to {worker_count} to avoid API throttling."
        )

    for _ in range(worker_count):
        t = threading.Thread(target=download, args=(progress_bar,))
        t.start()
        workers.append(t)

    queue.join()
                           
    for _ in workers:
        queue.put(None)

    for t in workers:
        t.join()

    if failures:
        print(f"Download finished with {len(failures)} failed date(s):")
        for day, error in failures[:20]:
            print(f"  {day}: {error}")
        if len(failures) > 20:
            print(f"  ... and {len(failures) - 20} more")
        raise RuntimeError("Some download dates failed. Rerun to retry missing dates.")

    print("Download complete!")


if __name__ == "__main__":
    main()
