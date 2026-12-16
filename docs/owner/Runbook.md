# Operations Runbook

## 1. Dashboard unavailable

**Symptoms:** Browser cannot connect to port 5000 or Flask stops.

1. Confirm Python is running:

   ```powershell
   Get-NetTCPConnection -LocalPort 5000 -State Listen
   ```

2. If needed, stop the conflicting process manually and restart `python run.py`.
3. Reopen <http://127.0.0.1:5000/>.
4. Review the PowerShell console for Flask or DuckDB exceptions.

Do not expose the local Flask server to untrusted networks without an
appropriate authentication and reverse-proxy design.

## 2. No trip data

**Symptoms:** The dashboard reports no trips or has no date range.

1. Check `config.json.output_dir`.
2. Verify matching `.parquet` or `.json` files exist.
3. Run `python main.py`.
4. Verify the source API is reachable.
5. Restart `run.py` so it rebuilds the file index.

For Parquet startup, confirm the source files contain the expected schema.
The application handles missing optional fields, but required trip identity,
taxi, and timestamp fields are needed for complete reports.

## 3. Download failures

**Symptoms:** `Error YYYY-MM-DD: ...` appears while running `main.py`.

1. Record the date and exception.
2. Check internet connectivity.
3. Confirm the Socrata endpoint is reachable:

   ```powershell
   Invoke-RestMethod "https://data.cityofchicago.org/resource/ajtu-isnz.json?$limit=1"
   ```

4. Retry one time. If rate limiting or service instability persists, reduce
   `threads` and retry later.
5. Do not delete partial or existing files unless the data has been confirmed
   corrupt.

## 4. Cache still returns old values

1. Confirm data files have been added or replaced.
2. Post to `/api/cache/clear`.
3. Reapply the date filter in the browser.
4. Restart `run.py` if cached values remain incorrect.

## 5. Port 5000 in use

Find the listening process and stop it only if it belongs to this application:

```powershell
Get-NetTCPConnection -LocalPort 5000 -State Listen
```

Use the reported PID to identify and stop the specific process. Restart
`python run.py` afterward.

## 6. Map tiles do not load

1. Check internet access.
2. Confirm the browser can reach `https://tile.openstreetmap.org`.
3. Check browser developer tools for certificate, content-security, or network errors.
4. Retry using a private network or approved proxy configuration.

The historical hotspot and attraction reports can continue to operate while
basemap tiles are unavailable.

## 7. Walking route unavailable

1. Confirm the user selected at least two attractions.
2. Check internet access.
3. Confirm the OSRM endpoint is reachable:

   ```powershell
   Invoke-WebRequest "https://routing.openstreetmap.de/health"
   ```

4. Try another route or a route within Chicago.
5. Record browser console errors if the service is reachable but routing fails.

## 8. Fare estimate is empty

1. Confirm the distance is between 0.2 and 40 miles.
2. Confirm the date range contains trip data.
3. Confirm `trip_miles` and `trip_total` fields exist.
4. Try a nearby distance or a broader date range.

## 9. Dependency or package failure

```powershell
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If dependency resolution differs from the existing environment, restore or
recreate `venv` only after preserving `requirements.txt` and local configuration.

## 10. Incident closure

Document:

- Detection time
- Impact and affected date ranges
- Root cause or known limitation
- Remediation
- Validation performed
- Follow-up owner and due date
