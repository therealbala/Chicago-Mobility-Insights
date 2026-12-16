# Standard Operating Procedure

## 1. Purpose

This procedure describes the standard setup and maintenance tasks for the
Chicago Mobility Insights dashboard.

## 2. Required environment

- Windows
- Python 3.10 or newer
- Internet access to the Chicago Data Portal and external map/routing services
- A valid `config.json` with a non-empty `output_dir`
- Disk space for daily trip files under `output_dir`

## 3. Daily data refresh

1. Open a PowerShell terminal in the project directory.
2. Activate the virtual environment:

   ```powershell
   .\venv\Scripts\Activate.ps1
   ```

3. Run the downloader:

   ```powershell
   python main.py
   ```

4. Confirm that new `YYYY/MM/YYYY-MM-DD.parquet` or `.json` files appear under
   the configured output directory.
5. Review the command output for `Error YYYY-MM-DD: ...` messages.
6. Investigate missing or failed days before starting the dashboard.

The downloader starts at `start_date` and continues through the latest trip
timestamp returned by the Chicago API. Existing daily files are not replaced.

## 4. Start the dashboard

### One-click startup

Double-click `setup_and_run.bat`. It creates or updates `venv`, installs
dependencies, validates `config.json`, starts `run.py`, and opens
<http://127.0.0.1:5000/>.

### Manual startup

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python run.py
```

## 5. Validate the dashboard

After startup, verify:

- The page loads at `http://127.0.0.1:5000/`
- Date boundaries match the available local data
- The selected date range returns trips
- Hourly, weekday, neighborhood, payment, and company reports render
- Pickup hotspots appear on the map
- Fare estimation returns a result for a valid distance
- Attraction search and route planning work
- Map tiles and walking routes load with internet access

## 6. Change configuration

Before changing `config.json`, stop the downloader and dashboard.

| Setting | Approved use |
|:---|:---|
| `format` | `parquet`, `json(pretty)`, or `json` |
| `start_date` | Earliest ISO date to download |
| `threads` | Positive worker count; use a conservative value to avoid source throttling |
| `output_dir` | Relative or absolute directory for daily files |

After changing formats or locations, restart the process and verify that
`main.py` and `run.py` resolve the same format and directory.

## 7. Clear application caches

Send:

```powershell
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:5000/api/cache/clear"
```

Use cache clearing after local data files are added or replaced.

## 8. Stop the dashboard

Stop the PowerShell window or press `Ctrl+C` in the process that runs
`python run.py`. If launched through `setup_and_run.bat`, close the application
window after the process stops.

## 9. Record operational changes

Record the date, operator, configuration change, source/API impact, validation
result, and rollback action in the project change log or approved ticket system.
