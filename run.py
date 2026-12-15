"""Chicago taxi API.

Daily files live at chicago_parquet/YYYY/MM/YYYY-MM-DD.parquet.
Startup only reads filenames plus one schema sample. Each request
scans the files inside the chosen dates, then reuses that result.
"""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from datetime import date, timedelta
from functools import lru_cache
from pathlib import Path
import logging
import re
import threading
import time
import json
import os

import duckdb
from flask import Flask, jsonify, render_template, request

BASE_DIR = Path(__file__).resolve().parent
CONFIG_FILE = BASE_DIR / "config.json"


def load_data_config() -> tuple[str, Path]:
    config: dict = {}
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            loaded = json.load(f)
        if isinstance(loaded, dict):
            config.update(loaded)

    format_value = (
        os.getenv("DOWNLOAD_FORMAT")
        or config.get("download_format")
        or config.get("output_format")
        or config.get("format")
        or "parquet"
    )
    normalized = str(format_value).strip().lower()
    normalized = normalized.replace("_", "-").replace(" ", "-")
    if normalized in {"json-pretty", "jsonpretty", "pretty-json", "pretty", "json(pretty)"}:
        data_format = "json"
    elif normalized in {"json", "compact", "compact-json"}:
        data_format = "json"
    elif normalized == "parquet":
        data_format = "parquet"
    else:
        raise ValueError(
            "Unsupported download format. Use 'json(pretty)', 'json', or 'parquet'."
        )

    output_dir = config.get("output_dir")
    if not output_dir:
        raise ValueError("config.json must define a non-empty 'output_dir'.")
    data_dir = Path(output_dir)
    if not data_dir.is_absolute():
        data_dir = BASE_DIR / data_dir
    return data_format, data_dir


DATA_FORMAT, DATA_DIR = load_data_config()
DATA_EXTENSION = "parquet" if DATA_FORMAT == "parquet" else "json"
DATE_RE = re.compile(rf"^(\d{{4}}-\d{{2}}-\d{{2}})\.{DATA_EXTENSION}$")

THREADS = 4
MEMORY_LIMIT = "4GB"
DEFAULT_DAYS = 14

# Official Chicago community areas, keyed as the codes stored in the files.
AREAS = {
    "1": "Rogers Park",
    "2": "West Ridge",
    "3": "Uptown",
    "4": "Lincoln Square",
    "5": "North Center",
    "6": "Lake View",
    "7": "Lincoln Park",
    "8": "Near North Side",
    "9": "Edison Park",
    "10": "Norwood Park",
    "11": "Jefferson Park",
    "12": "Forest Glen",
    "13": "North Park",
    "14": "Albany Park",
    "15": "Portage Park",
    "16": "Irving Park",
    "17": "Dunning",
    "18": "Montclare",
    "19": "Belmont Cragin",
    "20": "Hermosa",
    "21": "Avondale",
    "22": "Logan Square",
    "23": "Humboldt Park",
    "24": "West Town",
    "25": "Austin",
    "26": "West Garfield Park",
    "27": "East Garfield Park",
    "28": "Near West Side",
    "29": "North Lawndale",
    "30": "South Lawndale",
    "31": "Lower West Side",
    "32": "Loop",
    "33": "Near South Side",
    "34": "Armour Square",
    "35": "Douglas",
    "36": "Oakland",
    "37": "Fuller Park",
    "38": "Grand Boulevard",
    "39": "Kenwood",
    "40": "Washington Park",
    "41": "Hyde Park",
    "42": "Woodlawn",
    "43": "South Shore",
    "44": "Chatham",
    "45": "Avalon Park",
    "46": "South Chicago",
    "47": "Burnside",
    "48": "Calumet Heights",
    "49": "Roseland",
    "50": "Pullman",
    "51": "South Deering",
    "52": "East Side",
    "53": "West Pullman",
    "54": "Riverdale",
    "55": "Hegewisch",
    "56": "Garfield Ridge",
    "57": "Archer Heights",
    "58": "Brighton Park",
    "59": "McKinley Park",
    "60": "Bridgeport",
    "61": "New City",
    "62": "West Elsdon",
    "63": "Gage Park",
    "64": "Clearing",
    "65": "West Lawn",
    "66": "Chicago Lawn",
    "67": "West Englewood",
    "68": "Englewood",
    "69": "Greater Grand Crossing",
    "70": "Ashburn",
    "71": "Auburn Gresham",
    "72": "Beverly",
    "73": "Washington Heights",
    "74": "Mount Greenwood",
    "75": "Morgan Park",
    "76": "O'Hare",
    "77": "Edgewater",
}

WEEKDAYS = (
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
)

app = Flask(__name__)
logging.basicConfig(level=logging.INFO)
log = app.logger

_lock = threading.Lock()
_con: duckdb.DuckDBPyConnection | None = None


def connect() -> duckdb.DuckDBPyConnection:
    global _con
    if _con is None:
        _con = duckdb.connect()
        _con.execute(f"SET threads = {THREADS}")
        _con.execute(f"SET memory_limit = '{MEMORY_LIMIT}'")
        _con.execute("SET preserve_insertion_order = false")
    return _con


def build_index() -> list[tuple[date, str]]:
    found: list[tuple[date, str]] = []
    if not DATA_DIR.exists():
        return found
    for path in DATA_DIR.rglob(f"*.{DATA_EXTENSION}"):
        match = DATE_RE.search(path.name)
        if match:
            try:
                found.append((date.fromisoformat(match.group(1)), path.as_posix()))
            except ValueError:
                continue
    found.sort()
    return found


FILE_INDEX = build_index()
FILE_DATES = [item[0] for item in FILE_INDEX]
MIN_DATE = FILE_DATES[0] if FILE_DATES else date(2024, 1, 1)
MAX_DATE = FILE_DATES[-1] if FILE_DATES else date.today()
DEFAULT_START = max(MIN_DATE, MAX_DATE - timedelta(days=DEFAULT_DAYS - 1))


def files_between(start: date, end: date) -> list[str]:
    lo = bisect_left(FILE_DATES, start)
    hi = bisect_right(FILE_DATES, end)
    return [FILE_INDEX[i][1] for i in range(lo, hi)]


def relation(paths: list[str]) -> str:
    quoted = ", ".join("'" + path.replace("'", "''") + "'" for path in paths)
    reader = "read_parquet" if DATA_FORMAT == "parquet" else "read_json_auto"
    return f"{reader}([{quoted}], union_by_name=true)"


def column_names(sample: str) -> set[str]:
    reader = "read_parquet" if DATA_FORMAT == "parquet" else "read_json_auto"
    with _lock:
        rows = connect().execute(
            f"DESCRIBE SELECT * FROM {reader}('{sample}', union_by_name=true)"
        ).fetchall()
    return {row[0] for row in rows}


COLUMNS = column_names(FILE_INDEX[-1][1]) if FILE_INDEX else set()
missing = {"trip_id", "taxi_id", "trip_start_timestamp"} - COLUMNS
if FILE_INDEX and missing:
    raise RuntimeError(f"Required columns missing: {sorted(missing)}")


def num_expr(name: str) -> str:
    if name in COLUMNS:
        return f'TRY_CAST("{name}" AS DOUBLE)'
    return "NULL::DOUBLE"


def text_expr(name: str) -> str:
    if name in COLUMNS:
        return f'CAST("{name}" AS VARCHAR)'
    return "NULL::VARCHAR"


def as_float(value) -> float:
    if value is None:
        return 0.0
    return float(value)


def as_int(value) -> int:
    if value is None:
        return 0
    return int(value)


def area_name(code) -> str:
    if code is None:
        return "Unknown"
    text = str(code).strip()
    if not text:
        return "Unknown"
    try:
        text = str(int(float(text)))
    except ValueError:
        pass
    return AREAS.get(text, f"Area {text}")


def hour_label(hour: int) -> str:
    suffix = "AM" if hour < 12 else "PM"
    clock = hour % 12 or 12
    return f"{clock} {suffix}"


def parse_dates(start: str | None, end: str | None) -> tuple[date, date]:
    start = start or DEFAULT_START.isoformat()
    end = end or MAX_DATE.isoformat()
    try:
        start_date = date.fromisoformat(start)
        end_date = date.fromisoformat(end)
    except (ValueError, TypeError):
        raise ValueError("Invalid date format.")
    if start_date > end_date:
        raise ValueError("Start date must be on or before the end date.")
    if start_date < MIN_DATE or end_date > MAX_DATE:
        raise ValueError(f"Choose dates between {MIN_DATE} and {MAX_DATE}.")
    return start_date, end_date


def empty_dashboard(start: str, end: str, files: int) -> dict:
    return {
        "meta": {"start": start, "end": end, "files": files, "trips": 0},
        "kpi": {
            "trips": 0,
            "taxis": 0,
            "revenue": 0,
            "miles": 0,
            "avg_miles": 0,
            "avg_seconds": 0,
            "avg_fare": 0,
            "median_fare": 0,
            "avg_tip": 0,
            "tip_rate": 0,
            "fare_per_mile": 0,
        },
        "insights": [
            {
                "title": "No trips",
                "value": "—",
                "note": "No taxi files fall in this date range.",
            }
        ],
        "monthly": [],
        "payments": [],
        "companies": [],
        "taxis": [],
        "areas": [],
        "flows": [],
        "hotspots": [],
        "hourly": [],
        "weekdays": [],
        "weekend": [],
    }


def build_insights(kpi, hourly, weekdays, areas) -> list[dict]:
    insights = []

    if kpi["median_fare"]:
        per_mile = kpi["fare_per_mile"]
        mile_note = f" · ${per_mile:.2f} per mile" if per_mile else ""
        tip = kpi["tip_rate"]
        tip_note = f" · tips average {tip:.0%} of the fare" if tip else ""
        insights.append({
            "title": "Typical fare",
            "value": f"${kpi['median_fare']:.0f}",
            "note": f"Median trip total{mile_note}{tip_note}",
        })

    if hourly:
        peak = max(hourly, key=lambda row: row[1])
        total = sum(row[1] for row in hourly) or 1
        insights.append({
            "title": "Busiest hour",
            "value": hour_label(as_int(peak[0])),
            "note": f"{as_int(peak[1]):,} pickups · {peak[1] / total:.0%} of trips",
        })

    if areas:
        top = areas[0]
        insights.append({
            "title": "Busiest pickup",
            "value": area_name(top[0]),
            "note": f"{as_int(top[1]):,} trips started here",
        })

    if len(insights) < 4 and weekdays:
        busiest = max(weekdays, key=lambda row: row[1])
        insights.append({
            "title": "Busiest day",
            "value": WEEKDAYS[as_int(busiest[0]) % 7],
            "note": f"{as_int(busiest[1]):,} trip starts",
        })

    return insights[:4]


def rows_as_pairs(rows) -> list[dict]:
    return [{"name": row[0], "value": as_int(row[1])} for row in rows]


def compute_dashboard(start: date, end: date) -> dict:
    started = time.perf_counter()
    start_s = start.isoformat()
    end_s = end.isoformat()
    paths = files_between(start, end)
    if not paths:
        return empty_dashboard(start_s, end_s, 0)

    source = relation(paths)
    # ISO timestamps sort lexicographically, so the next day is a safe upper bound.
    upper = (end + timedelta(days=1)).isoformat()
    filtered = f"""
        CREATE TEMP TABLE filtered AS
        SELECT
            taxi_id,
            TRY_CAST(trip_start_timestamp AS TIMESTAMP) AS trip_ts,
            TRY_CAST(trip_start_timestamp AS DATE) AS trip_date,
            {num_expr("trip_total")} AS trip_total,
            {num_expr("trip_miles")} AS trip_miles,
            {num_expr("trip_seconds")} AS trip_seconds,
            {num_expr("fare")} AS fare,
            {num_expr("tips")} AS tips,
            {text_expr("payment_type")} AS payment_type,
            {text_expr("company")} AS company,
            {text_expr("pickup_community_area")} AS pickup_area,
            {text_expr("dropoff_community_area")} AS dropoff_area,
            {num_expr("pickup_centroid_latitude")} AS latitude,
            {num_expr("pickup_centroid_longitude")} AS longitude
        FROM {source}
        WHERE trip_start_timestamp >= ?
          AND trip_start_timestamp < ?
    """

    hotspot_floor = 5 if (end - start).days > 31 else 2
    con = connect()
    try:
        con.execute("DROP TABLE IF EXISTS filtered")
        con.execute(filtered, [start_s, upper])

        kpi_row = con.execute("""
            SELECT
                COUNT(*),
                COUNT(DISTINCT taxi_id),
                SUM(trip_total),
                SUM(trip_miles),
                AVG(trip_miles),
                AVG(trip_seconds),
                AVG(trip_total),
                MEDIAN(trip_total),
                AVG(tips),
                SUM(tips) FILTER (WHERE fare > 0),
                SUM(fare) FILTER (WHERE fare > 0),
                SUM(trip_total) FILTER (WHERE trip_miles > 0.2),
                SUM(trip_miles) FILTER (WHERE trip_miles > 0.2)
            FROM filtered
        """).fetchone()

        monthly = con.execute("""
            SELECT STRFTIME(trip_date, '%Y-%m'), COUNT(*)
            FROM filtered
            WHERE trip_date IS NOT NULL
            GROUP BY 1
            ORDER BY 1
        """).fetchall()

        payments = con.execute("""
            SELECT COALESCE(NULLIF(TRIM(payment_type), ''), 'Unknown'), COUNT(*)
            FROM filtered
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT 8
        """).fetchall()

        companies = con.execute("""
            SELECT COALESCE(NULLIF(TRIM(company), ''), 'Unknown'), COUNT(*)
            FROM filtered
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT 8
        """).fetchall()

        taxis = con.execute("""
            SELECT CAST(taxi_id AS VARCHAR), COUNT(*)
            FROM filtered
            WHERE taxi_id IS NOT NULL
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT 8
        """).fetchall()

        areas = con.execute("""
            SELECT COALESCE(NULLIF(TRIM(pickup_area), ''), ''), COUNT(*)
            FROM filtered
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT 12
        """).fetchall()

        flows = con.execute("""
            SELECT
                COALESCE(NULLIF(TRIM(pickup_area), ''), ''),
                COALESCE(NULLIF(TRIM(dropoff_area), ''), ''),
                COUNT(*)
            FROM filtered
            WHERE NULLIF(TRIM(pickup_area), '') IS NOT NULL
              AND NULLIF(TRIM(dropoff_area), '') IS NOT NULL
            GROUP BY 1, 2
            ORDER BY 3 DESC
            LIMIT 8
        """).fetchall()

        hotspots = con.execute(f"""
            SELECT ROUND(latitude, 3), ROUND(longitude, 3), COUNT(*)
            FROM filtered
            WHERE latitude BETWEEN 41.60 AND 42.05
              AND longitude BETWEEN -87.95 AND -87.50
            GROUP BY 1, 2
            HAVING COUNT(*) >= {int(hotspot_floor)}
            ORDER BY 3 DESC
            LIMIT 900
        """).fetchall()

        hourly = con.execute("""
            SELECT EXTRACT(HOUR FROM trip_ts)::INTEGER, COUNT(*)
            FROM filtered
            WHERE trip_ts IS NOT NULL
            GROUP BY 1
            ORDER BY 1
        """).fetchall()

        weekdays = con.execute("""
            SELECT DAYOFWEEK(trip_date)::INTEGER, COUNT(*)
            FROM filtered
            WHERE trip_date IS NOT NULL
            GROUP BY 1
            ORDER BY 1
        """).fetchall()
    finally:
        con.execute("DROP TABLE IF EXISTS filtered")

    fare_sum = as_float(kpi_row[10])
    mile_sum = as_float(kpi_row[12])
    kpi = {
        "trips": as_int(kpi_row[0]),
        "taxis": as_int(kpi_row[1]),
        "revenue": as_float(kpi_row[2]),
        "miles": as_float(kpi_row[3]),
        "avg_miles": as_float(kpi_row[4]),
        "avg_seconds": as_float(kpi_row[5]),
        "avg_fare": as_float(kpi_row[6]),
        "median_fare": as_float(kpi_row[7]),
        "avg_tip": as_float(kpi_row[8]),
        "tip_rate": (as_float(kpi_row[9]) / fare_sum) if fare_sum else 0.0,
        "fare_per_mile": (as_float(kpi_row[11]) / mile_sum) if mile_sum else 0.0,
    }

    weekend_trips = 0
    weekday_trips = 0
    for day, count in weekdays:
        if as_int(day) in (0, 6):
            weekend_trips += as_int(count)
        else:
            weekday_trips += as_int(count)

    payload = {
        "meta": {
            "start": start_s,
            "end": end_s,
            "files": len(paths),
            "trips": kpi["trips"],
        },
        "kpi": kpi,
        "insights": build_insights(kpi, hourly, weekdays, areas),
        "monthly": [{"name": row[0], "value": as_int(row[1])} for row in monthly],
        "payments": rows_as_pairs(payments),
        "companies": rows_as_pairs(companies),
        "taxis": rows_as_pairs(taxis),
        "areas": [
            {"name": area_name(row[0]), "value": as_int(row[1])}
            for row in areas
        ],
        "flows": [
            {
                "pickup": area_name(row[0]),
                "dropoff": area_name(row[1]),
                "trips": as_int(row[2]),
            }
            for row in flows
        ],
        "hotspots": [
            {"lat": as_float(row[0]), "lon": as_float(row[1]), "trips": as_int(row[2])}
            for row in hotspots
        ],
        "hourly": [
            {"hour": as_int(row[0]), "trips": as_int(row[1])}
            for row in hourly
        ],
        "weekdays": [
            {"day": as_int(row[0]), "trips": as_int(row[1])}
            for row in weekdays
        ],
        "weekend": [
            {"period": "Weekday", "trips": weekday_trips},
            {"period": "Weekend", "trips": weekend_trips},
        ],
    }

    elapsed = time.perf_counter() - started
    log.info(
        "dashboard %s..%s files=%s trips=%s %.2fs",
        start_s,
        end_s,
        len(paths),
        kpi["trips"],
        elapsed,
    )
    return payload


@lru_cache(maxsize=6)
def get_dashboard(start: str, end: str) -> dict:
    start_date, end_date = parse_dates(start, end)
    with _lock:
        return compute_dashboard(start_date, end_date)


@lru_cache(maxsize=24)
def get_fare(start: str, end: str, miles_key: str) -> dict:
    start_date, end_date = parse_dates(start, end)
    miles = float(miles_key)
    band = max(0.5, miles * 0.2)
    low = max(0.2, miles - band)
    high = miles + band
    paths = files_between(start_date, end_date)
    if not paths or "trip_miles" not in COLUMNS or "trip_total" not in COLUMNS:
        return {"miles": miles, "trips": 0}

    upper = (end_date + timedelta(days=1)).isoformat()
    query = f"""
        SELECT
            COUNT(*),
            MEDIAN(total),
            AVG(total),
            QUANTILE_CONT(total, 0.25),
            QUANTILE_CONT(total, 0.75)
        FROM (
            SELECT {num_expr("trip_total")} AS total
            FROM {relation(paths)}
            WHERE trip_start_timestamp >= ?
              AND trip_start_timestamp < ?
              AND {num_expr("trip_miles")} BETWEEN ? AND ?
              AND {num_expr("trip_total")} > 0
        )
    """
    with _lock:
        row = connect().execute(
            query,
            [start_date.isoformat(), upper, low, high],
        ).fetchone()

    trips = as_int(row[0])
    return {
        "miles": round(miles, 1),
        "band": [round(low, 2), round(high, 2)],
        "trips": trips,
        "median": round(as_float(row[1]), 2) if trips else 0,
        "average": round(as_float(row[2]), 2) if trips else 0,
        "low_fare": round(as_float(row[3]), 2) if trips else 0,
        "high_fare": round(as_float(row[4]), 2) if trips else 0,
    }


@app.route("/")
def index():
    return render_template(
        "index.html",
        min_date=MIN_DATE.isoformat(),
        max_date=MAX_DATE.isoformat(),
        default_start=DEFAULT_START.isoformat(),
    )


@app.route("/api/dashboard")
def api_dashboard():
    start = request.args.get("start")
    end = request.args.get("end")
    try:
        start_date, end_date = parse_dates(start, end)
        return jsonify(get_dashboard(start_date.isoformat(), end_date.isoformat()))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        log.exception("Dashboard query failed")
        return jsonify({"error": "Dashboard query failed. Check the server log."}), 500


@app.route("/api/fare")
def api_fare():
    try:
        miles = float(request.args.get("miles", ""))
    except (TypeError, ValueError):
        return jsonify({"error": "Miles must be a number."}), 400
    if miles < 0.2 or miles > 40:
        return jsonify({"error": "Ask for a distance between 0.2 and 40 miles."}), 400
    try:
        start_date, end_date = parse_dates(
            request.args.get("start"),
            request.args.get("end"),
        )
        return jsonify(
            get_fare(start_date.isoformat(), end_date.isoformat(), f"{miles:.1f}")
        )
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        log.exception("Fare query failed")
        return jsonify({"error": "Fare lookup failed. Check the server log."}), 500


@app.route("/api/cache/clear", methods=["POST"])
def clear_cache():
    get_dashboard.cache_clear()
    get_fare.cache_clear()
    return jsonify({"ok": True})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False, threaded=True)
