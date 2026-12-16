
# Chicago Mobility Insights

<div align="center">

![Dashboard overview](docs/images/chicago-ride-insights-hero.png)

![Status](https://img.shields.io/badge/Status-Active-202020)
![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.1-000000?logo=flask&logoColor=white)
![DuckDB](https://img.shields.io/badge/DuckDB-2.0-FFF000?logo=duckdb&logoColor=222222)
![Chart.js](https://img.shields.io/badge/Chart.js-4.4-EF4444?logo=chartdotjs&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9-199900?logo=leaflet&logoColor=white)

</div>

> A responsive mobility dashboard for Chicago taxi activity, fare analysis,
> attractions, pickup hotspots, and walking routes.

---

## Dashboard overview

The dashboard is designed as a compact mobility workspace rather than a
collection of separate reports.

- **Date controls** set the analysis period and provide 14-, 30-, 90-day, and
  complete-range shortcuts.
- **Period highlights** summarize the typical fare, busiest hour, busiest
  pickup area, and busiest weekday.
- **Pickup map** combines historical taxi activity with searchable Chicago
  attractions.
- **Flat card layout** keeps KPIs, map controls, reports, and route planning
  easy to scan on desktop and mobile screens.

The preview above is a focused screenshot of the primary workspace; detailed
analytics continue below the map.

---

## Highlights

| Analytics | Mobility planning | Reports |
|:---|:---|:---|
| Trips, taxis, fares, distance, duration, revenue, and tips | Attraction search, pickup map, and suggested walking route | Hourly, weekday, monthly, payment, neighborhood, and company views |

- Compact **K/M** values with exact hover details
- Downloads the 2024+ Chicago taxi dataset from the public SODA API (no API key)
- Configurable **Parquet** or **JSON** data
- 14, 30, 90-day and complete date-range presets
- Segment-by-segment route and 30-day taxi fare estimates
- Printable PDF itinerary
- Cached DuckDB queries

---

## Technology stack

| <small>Core</small> | <small>Data</small> | <small>Interface</small> | <small>Maps & Routes</small> |
|:---|:---|:---|:---|
| <small><img src="https://cdn.simpleicons.org/python/3776AB" alt="" width="14" height="14"> Python · <img src="https://cdn.simpleicons.org/flask/000000" alt="" width="14" height="14"> Flask · <img src="https://cdn.simpleicons.org/powershell/5391FE" alt="" width="14" height="14"> PowerShell</small> | <small><img src="https://cdn.simpleicons.org/duckdb/222222" alt="" width="14" height="14"> DuckDB · <img src="https://cdn.simpleicons.org/apacheparquet/0066CC" alt="" width="14" height="14"> Parquet · <img src="https://cdn.simpleicons.org/json/222222" alt="" width="14" height="14"> JSON</small> | <small><img src="https://cdn.simpleicons.org/javascript/F7DF1E" alt="" width="14" height="14"> JavaScript · <img src="https://cdn.simpleicons.org/html5/E34F26" alt="" width="14" height="14"> HTML/CSS · <img src="https://cdn.simpleicons.org/chartdotjs/EF4444" alt="" width="14" height="14"> Chart.js · DM Sans + Manrope</small> | <small><img src="https://cdn.simpleicons.org/leaflet/199900" alt="" width="14" height="14"> Leaflet · <img src="https://cdn.simpleicons.org/openstreetmap/7EBC6F" alt="" width="14" height="14"> OpenStreetMap · OSRM</small> |

---

## Quick start

### Recommended: Windows one-click launcher

Double-click:

```text
setup_and_run.bat
```

The launcher:

1. Creates `venv` if it does not exist
2. Installs `requirements.txt`
3. Validates `config.json`
4. Starts [run.py](run.py)
5. Opens <http://127.0.0.1:5000/>

### Manual setup

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python run.py
```

---

## Configuration

Set the downloader options in the project-root `config.json`:

```json
{
  "format": "parquet",
  "start_date": "2024-01-01",
  "threads": 4,
  "output_dir": "data"
}
```

| Setting | Description |
|:---|:---|
| `format` | Output format: `parquet` (recommended), `json`, or `pretty` (`json(pretty)` is also accepted). |
| `start_date` | First day to download, inclusive, in `YYYY-MM-DD` format. The currently enabled dataset starts on January 1, 2024. |
| `threads` | Requested downloader workers. The downloader caps this at **4** and spaces API calls by at least 0.5 seconds to reduce rate limiting. |
| `output_dir` | Required destination folder. Relative paths are resolved from the project directory; absolute paths are also supported. |

Daily files are saved under `output_dir/YYYY/MM/`. Parquet uses `.parquet`;
both JSON options use `.json`. `pretty` formats JSON for readability, while
`json` writes compact files. Each day is fetched in ordered pages of up to
50,000 rows (the current `PAGE_SIZE`) until all records are retrieved. The
terminal progress bar shows completed days, records fetched, skipped files,
failures, and the active page.
Existing daily files are skipped, so rerunning after a failure retries dates
that were not saved.

Set `DOWNLOAD_FORMAT` in the environment to override the `format` value without
editing `config.json`. The configuration file must exist and specify a
non-empty `output_dir` before the downloader can start.

---

## Data workflow

```mermaid
flowchart LR
    API[Chicago Open Data] --> Downloader[main.py]
    Downloader --> Choice{Configured format}
    Choice -->|Parquet| P[Daily Parquet]
    Choice -->|JSON| J[Daily JSON]
    P --> DuckDB
    J --> DuckDB
    DuckDB --> Flask
    Flask --> UI[Dashboard, charts, map, routes]
```

Download daily data:

```powershell
python main.py
```

Required source fields:

- `trip_id`
- `taxi_id`
- `trip_start_timestamp`

Optional fields include fare, mileage, duration, payment, company,
community areas, tips, and pickup coordinates.

---

## Source details

| Source | Role | Details |
|:---|:---|:---|
| [Chicago Data Portal - Taxi Trips (2024-)](https://data.cityofchicago.org/Transportation/Taxi-Trips-2024-/ajtu-isnz) | Trip data | Official City of Chicago taxi-trip records, beginning January 2024 |
| [Chicago Data Portal - Taxi Trips (2013-2023)](https://data.cityofchicago.org/Transportation/Taxi-Trips-2013-2023-/wrvz-psew) | Historical trip data | Official City of Chicago taxi-trip records through December 2023; not currently enabled in the downloader |
| [Socrata API](https://data.cityofchicago.org/resource/ajtu-isnz.json) | Data access | Public JSON endpoint used by `main.py`; no API key required |
| [OpenStreetMap](https://www.openstreetmap.org/) | Map tiles | Basemap tiles and map attribution |
| [OSRM routing service](https://routing.openstreetmap.de/) | Walking routes | Foot-routing endpoint used by the route planner |
| [Chicago attractions](static/js/map.js) | Route stops | Curated landmark, museum, park, shopping, and sports locations with individual venue links |

The downloader requests daily records where `trip_start_timestamp` falls within
each configured date and saves them as Parquet or JSON files. The dashboard
uses the published City of Chicago dataset only; it does not independently
verify trip reports. Taxi IDs are consistent within the source for a taxi
medallion, trip timestamps are rounded to the nearest 15 minutes, and census
tract or location values may be suppressed or blank to protect privacy.

The source is also subject to reporting delays and gaps because some trips are
not reported to the City. Cash tips generally may not be recorded. Walking
distances and estimated arrival times come from the external routing service
and can change with route availability, closures, or traffic.

The downloader currently uses [Taxi Trips (2024+)](
https://data.cityofchicago.org/Transportation/Taxi-Trips-2024-/ajtu-isnz/about_data).
The historical 2013–2023 dataset is not currently enabled in the downloader.

---

## Reports

| Report | Includes |
|:---|:---|
| Trip summary | Trips, taxis, revenue, miles, fare, duration, and tips |
| Pickup activity | Hourly and neighborhood hotspots |
| Time trends | Weekday and monthly trip patterns |
| Revenue mix | Payment and taxi-company breakdown |
| Fare estimate | Historical fare range for a requested distance |

Large values display in **K/M notation**. Exact values remain available as titles
and in report details.

---

## Route planner

1. Search or filter attractions.
2. Select at least two attractions.
3. Choose **Plan route**.
4. Review the suggested stop order.
5. Compare walking distance/time with 30-day taxi fare estimates.
6. Choose **Save PDF** to print or save the itinerary.

For each stop pair, the planner shows distance, average taxi fare, and likely
fare range based on comparable historical rides.

> Walking routes use an external routing service and may vary with closures or traffic.

---

## API endpoints

| Method | Endpoint | Purpose |
|:---|:---|:---|
| `GET` | `/` | Dashboard |
| `GET` | `/api/dashboard?start=YYYY-MM-DD&end=YYYY-MM-DD` | Aggregated reports |
| `GET` | `/api/fare?start=YYYY-MM-DD&end=YYYY-MM-DD&miles=5` | Historical fare estimate |
| `POST` | `/api/cache/clear` | Clear report caches |

---

## Project structure

```text
config.json
setup_and_run.bat
main.py
run.py
requirements.txt
templates/
static/
  css/
  js/
data/
docs/
  images/
  owner/
    README.md
    SOP.md
    Analytics.md
    Architecture.md
    Runbook.md
    Data-Governance.md
```

---

## Troubleshooting

| Issue | Action |
|:---|:---|
| No trip data | Run `python main.py` or verify `config.json.output_dir` |
| Port 5000 is busy | Stop the process using port 5000, then run `python run.py` |
| Missing dependencies | Run `python -m pip install -r requirements.txt` |
| Routing unavailable | Check internet access to the external routing service |
| PDF route button disabled | Add at least two attractions and select **Plan route** |

---

## Owner documentation

Project operating documentation is available in [docs/owner/](docs/owner/):

- [SOP](docs/owner/SOP.md)
- [Analytics guide](docs/owner/Analytics.md)
- [Architecture](docs/owner/Architecture.md)
- [Operations runbook](docs/owner/Runbook.md)
- [Data governance](docs/owner/Data-Governance.md)
