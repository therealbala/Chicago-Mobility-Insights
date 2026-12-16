# System Architecture

## Components

| Component | File or service | Responsibility |
|:---|:---|:---|
| Downloader | `main.py` | Downloads daily trip records from the Chicago Socrata API |
| Web application | `run.py` | Hosts the Flask application and DuckDB reporting queries |
| Dashboard UI | `templates/index.html` | Presents filters, reports, map, and route controls |
| Charting | `templates/index.html` (Chart.js CDN), `static/js/dashboard.js` | Loads API data and renders charts |
| Map | `static/js/map.js` | Renders Leaflet map tiles, attractions, and pickup hotspots |
| Route planner | `static/js/routes.js` | Calls the foot-routing API and creates itinerary output |
| Local data | `config.json.output_dir` | Stores daily Parquet or JSON source files |

## Data flow

```mermaid
flowchart LR
    C[Chicago Data Portal] --> A[Socrata API]
    A --> D[main.py]
    D --> F[Daily Parquet or JSON]
    F --> U[DuckDB in run.py]
    U --> V[Flask JSON API]
    V --> H[Browser UI]
    O[OpenStreetMap] --> H
    R[OSRM Foot Routing] --> H
```

## Runtime model

- Flask runs locally on `127.0.0.1:5000`.
- DuckDB runs in-process and is shared through a single connection.
- Daily files are discovered at startup and re-indexed after application startup
  when the file index is rebuilt.
- Dashboard and fare responses are cached with Python `lru_cache`.
- The dashboard cache holds six date ranges; the fare cache holds twenty-four
  key combinations.
- Queries are serialized with a lock around shared DuckDB access.

## API surface

| Method | Path | Response |
|:---|:---|:---|
| `GET` | `/` | Dashboard HTML |
| `GET` | `/api/dashboard` | Aggregated report JSON |
| `GET` | `/api/fare` | Historical fare estimate JSON |
| `POST` | `/api/cache/clear` | Cache reset confirmation |

## External dependencies

| Dependency | Used for |
|:---|:---|
| Chicago Socrata API | Taxi trip source |
| OpenStreetMap | Basemap and attraction map context |
| OSRM routing endpoint | Walking route geometry and travel estimates |
| Google Fonts/CDN assets | Interface fonts and browser libraries |

Map and route features require network access. Core reports can operate from
local trip files even if external map services are unavailable.
