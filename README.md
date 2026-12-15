
# Chicago Mobility Insights

<div align="center">

![Dashboard preview](docs/images/chicago-ride-insights.png)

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

## Highlights

| Analytics | Mobility planning | Reports |
|:---|:---|:---|
| Trips, taxis, fares, distance, duration, revenue, and tips | Attraction search, pickup map, and suggested walking route | Hourly, weekday, monthly, payment, neighborhood, and company views |

- Compact **K/M** values with exact hover details
- Configurable **Parquet** or **JSON** data
- 14, 30, 90-day and complete date-range presets
- Segment-by-segment route and 30-day taxi fare estimates
- Printable PDF itinerary
- Cached DuckDB queries

---

## Technology stack

<div align="center">

| Core | Data | Interface | Maps & Routes |
|:---:|:---:|:---:|:---:|
| ![Python](https://cdn.simpleicons.org/python/3776AB)<br>**Python** | ![Parquet](https://cdn.simpleicons.org/apacheparquet/0066CC)<br>**Parquet** | ![JavaScript](https://cdn.simpleicons.org/javascript/F7DF1E)<br>**JavaScript** | ![OpenStreetMap](https://cdn.simpleicons.org/openstreetmap/7EBC6F)<br>**OpenStreetMap** |
| ![Flask](https://cdn.simpleicons.org/flask/000000)<br>**Flask** | ![DuckDB](https://cdn.simpleicons.org/duckdb/222222)<br>**DuckDB** | ![Chart.js](https://cdn.simpleicons.org/chartdotjs/EF4444)<br>**Chart.js** | ![Leaflet](https://cdn.simpleicons.org/leaflet/199900)<br>**Leaflet** |
| ![PowerShell](https://cdn.simpleicons.org/powershell/5391FE)<br>**PowerShell** | ![JSON](https://cdn.simpleicons.org/json/222222)<br>**JSON** | ![HTML5](https://cdn.simpleicons.org/html5/E34F26)<br>**HTML5** | ![Google Fonts](https://cdn.simpleicons.org/googlefonts/4285F4)<br>**Google Sans** |

</div>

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

Edit `config.json`:

```json
{
  "format": "parquet",
  "start_date": "2024-01-01",
  "threads": 200,
  "output_dir": "data"
}
```

| Format | Saved location |
|:---|:---|
| `parquet` | `output_dir/YYYY/MM/YYYY-MM-DD.parquet` |
| `json(pretty)` / `pretty` | Pretty daily JSON |
| `json` / `compact` | Compact daily JSON |

- Relative `output_dir` paths resolve from the project directory.
- `DOWNLOAD_FORMAT` can override the configured format.
- A missing `config.json` or `output_dir` prevents data startup.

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
=======
# Chicago-Mobility-Insights
**Chicago Ride Insights** is a Flask-based analytics dashboard for exploring Chicago taxi trips. It visualizes fares, mileage, ride patterns, pickup hotspots, neighborhoods, and attractions using DuckDB and interactive maps. It also supports date filtering, fare estimates, and walking route planning.
>>>>>>> 106ceae460f50e4206fa645020a3a0a9336133e2
