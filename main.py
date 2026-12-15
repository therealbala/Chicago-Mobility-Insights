
import requests
import json
import threading
import os

from pathlib import Path
from datetime import date, timedelta
from queue import Queue

API = "https://data.cityofchicago.org/resource/ajtu-isnz.json"
BASE_DIR = Path(__file__).resolve().parent
CONFIG_FILE = BASE_DIR / "config.json"
queue = Queue()


def load_config():
    default = {
        "format": "parquet",
        "start_date": "2024-01-01",
        "threads": 200,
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


def download():

    while True:
        day = queue.get()

        if day is None:
            queue.task_done()
            break

        try:       
            folder = FOLDER / str(day.year) / f"{day.month:02d}"
            folder.mkdir(parents=True, exist_ok=True)

            suffix = ".parquet" if OUTPUT_FORMAT == "parquet" else ".json"
            file = folder / f"{day}{suffix}"

            if file.exists():
                #queue.task_done()
                continue

            next_day = day + timedelta(days=1)

            params = {
                "$where": (
                    f"trip_start_timestamp >= '{day}T00:00:00' "
                    f"AND trip_start_timestamp < '{next_day}T00:00:00'"
                ),
                "$limit": 50000
            }

            response = requests.get(API, params=params, timeout=120)
            response.raise_for_status()

            data = response.json()
            save_records(data, file)

            print(f"{day}: {len(data):,} records")

        except Exception as e:
            print(f"Error {day}: {e}")

        finally:
            queue.task_done()


def main():
             
    response = requests.get(
        API,
        params={"$select": "max(trip_start_timestamp) AS latest"}
    )
    response.raise_for_status()

    latest = date.fromisoformat(
        response.json()[0]["latest"][:10]
    )
                        
    day = START_DATE

    while day <= latest:
        queue.put(day)
        day += timedelta(days=1)
                                 
    workers = []

    for _ in range(THREADS):
        t = threading.Thread(target=download)
        t.start()
        workers.append(t)

    queue.join()
                           
    for _ in workers:
        queue.put(None)

    for t in workers:
        t.join()

    print("Download complete!")


if __name__ == "__main__":
    main()
