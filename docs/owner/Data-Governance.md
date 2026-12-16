# Data Governance

## Data sources

| Source | Stewardship and access |
|:---|:---|
| [Taxi Trips (2024-)](https://data.cityofchicago.org/Transportation/Taxi-Trips-2024-/ajtu-isnz) | City of Chicago; official Socrata dataset |
| [Socrata JSON API](https://data.cityofchicago.org/resource/ajtu-isnz.json) | Public API; dataset resource ID `ajtu-isnz` |
| [OpenStreetMap](https://www.openstreetmap.org/) | Open map and tile providers |
| [OSRM routing service](https://routing.openstreetmap.de/) | External walking route calculation |
| [Curated attractions](../../static/js/map.js) | Maintained locally with venue URLs |

## Intended use

Permitted uses include internal analysis, reporting, route planning, and
demonstration of Chicago taxi patterns. The application does not verify trip
accuracy and does not make real-time operational decisions.

Do not present estimated fares, historical medians, or walking route durations
as guaranteed prices or arrival times.

## Privacy and de-identification

The source is reported as an official public dataset with privacy protection:

- Taxi IDs are consistent identifiers associated with a taxi but do not expose
  a medallion number.
- Trip timestamps are rounded to the nearest 15 minutes.
- Census tract values may be suppressed.
- Centroid location values may be hidden or outside Chicago.

Operators must not attempt to reverse-identify vehicles or passengers. Local
exports should not be joined with unrelated personal data.

## Data quality

Known quality concerns:

- Not all trips are reported.
- Reporting may arrive late or be revised.
- Some fare, tip, company, payment, or location values are missing.
- Cash tips generally may not be captured.
- Source fields can vary; DuckDB expressions handle missing text/numeric fields.

Operators should compare source metadata and API availability before making
business or policy claims.

## Retention

Daily files under `output_dir` are local analytical copies. Retention is
controlled by the project operator. Before deleting data:

1. Record the date range and file format.
2. Confirm whether the data is replaceable from the source.
3. Take a backup if the range is needed for an audit or report.
4. Clear caches after a delete or replacement.
5. Restart `run.py` and validate the resulting date range.

No automatic retention policy is implemented in the current application.

## Change control

Changes to source ID, field mappings, reporting formulas, date ranges, or data
formats require:

1. A written change request.
2. A review of downstream report impact.
3. Testing with at least one known date range.
4. Cache clearing after deployment.
5. Update to [Analytics.md](Analytics.md) and [SOP.md](SOP.md).

## External service attribution

The dashboard should retain attribution for OpenStreetMap and its contributors.
Any public deployment must also review licensing and usage requirements for:

- Chicago Data Portal content
- OpenStreetMap map tiles
- Routing provider use
- Leaflet, Chart.js, Google Fonts, and other interface assets
