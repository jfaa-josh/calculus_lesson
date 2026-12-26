"""Download a year of day lengths and save them to data/day_length.csv.

This has already been run; the website only reads the CSV. Run it again only to
add a city:  python tools/download_day_lengths.py

Source: Open-Meteo.com historical weather API (free, no key, CC BY 4.0).
"""

import csv
import json
import urllib.parse
import urllib.request
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "data" / "day_length.csv"
YEAR = 2025  # not a leap year, so exactly 365 days
CITIES = {
    "Portland, ME": (43.6591, -70.2568, "America/New_York"),
    "Denver, CO": (39.7392, -104.9903, "America/Denver"),
    "Orlando, FL": (28.5383, -81.3792, "America/New_York"),
}


def download(latitude, longitude, timezone):
    query = urllib.parse.urlencode({
        "latitude": latitude,
        "longitude": longitude,
        "start_date": f"{YEAR}-01-01",
        "end_date": f"{YEAR}-12-31",
        "daily": "daylight_duration",
        "timezone": timezone,
    })
    url = f"https://archive-api.open-meteo.com/v1/archive?{query}"
    with urllib.request.urlopen(url, timeout=30) as response:
        daily = json.load(response)["daily"]
    return list(zip(daily["time"], daily["daylight_duration"]))


def main():
    rows = []
    for city, place in CITIES.items():
        days = download(*place)
        if len(days) != 365 or any(seconds is None for _, seconds in days):
            raise SystemExit(f"Incomplete data for {city}; nothing was saved.")
        rows += [(city, date, f"{seconds / 60:.3f}") for date, seconds in days]
    with OUTPUT.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(["city", "date", "day_length_minutes"])
        writer.writerows(rows)
    print(f"Saved {len(rows)} rows to {OUTPUT}")


if __name__ == "__main__":
    main()
