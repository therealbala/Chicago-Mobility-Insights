# Analytics Guide

## Scope

The dashboard analyzes the City of Chicago Taxi Trips (2024-) Socrata dataset.
It reports historical trip activity and does not provide live taxi availability
or real-time crowd estimates.

## Date filtering

The dashboard includes records where `trip_start_timestamp` is on or after the
selected start date and before the day after the selected end date. Presets:

| Preset | Behavior |
|:---|:---|
| 14 days | End date minus 13 days through end date |
| 30 days | End date minus 29 days through end date |
| 90 days | End date minus 89 days through end date |
| All | From the earliest available file through the latest available date |

## KPI definitions

| KPI | Definition |
|:---|:---|
| Trips | Count of source records in the selected date range |
| Taxis | Distinct non-filtered `taxi_id` values |
| Revenue | Sum of `trip_total` |
| Miles | Sum of `trip_miles` |
| Average miles | Average `trip_miles` across trips |
| Average duration | Average `trip_seconds` |
| Average fare | Average `trip_total` |
| Median fare | Median `trip_total` |
| Average tip | Average `tips` |
| Tip rate | Sum of tips divided by sum of fares; fares must be greater than zero |
| Fare per mile | Sum of `trip_total` divided by sum of `trip_miles`; only trips above 0.2 miles contribute to both values |

Invalid numeric values are converted by DuckDB expressions and missing data is
generally excluded by the related aggregation.

## Report definitions

- **Monthly:** Trip counts grouped by trip month.
- **Payments:** Top eight payment types and trip counts.
- **Companies:** Top eight taxi companies and trip counts.
- **Most active taxis:** Top eight taxi IDs and trip counts.
- **Pickup neighborhoods:** Top twelve pickup community areas.
- **Community-area flows:** Top eight pickup-to-dropoff area pairs.
- **Pickup hotspots:** Latitude/longitude groups rounded to three decimals.
  Locations outside Chicago bounds are excluded.
- **Hourly activity:** Trip starts grouped by hour.
- **Weekday activity:** Trip starts grouped by day of week.

Hotspot minimum counts are five per coordinate group for ranges longer than
31 days and two for shorter ranges.

## Fare estimate

The fare estimator accepts 0.2 through 40 miles. It compares trips whose
distance is within +/-20 percent of the requested distance, with a minimum
distance band of 0.5 miles.

The returned values are:

| Value | Definition |
|:---|:---|
| Trips | Number of positive-total trips in the distance band |
| Median | Median `trip_total` |
| Average | Mean `trip_total` |
| Low fare | 25th percentile of `trip_total` |
| High fare | 75th percentile of `trip_total` |

The estimator is descriptive, not a quote or guaranteed fare.

## Route planner

The walking route is generated externally using foot routing. Taxi fare ranges
between selected stops use the same historical fare estimator over the most
recent 30 days available in the selected dashboard data.

## Known limitations

- Source trips may be missing due to reporting delays or non-reporting.
- Trip timestamps are rounded to the nearest 15 minutes.
- Taxi IDs protect medallion identity but remain consistent per taxi.
- Census tract and location values may be suppressed or blank.
- Cash tips generally may not be recorded.
- Payment or company names may be blank or mapped to `Unknown`.
- Historical patterns may not reflect current demand or service availability.
- OpenStreetMap routing and map tiles depend on external services.
