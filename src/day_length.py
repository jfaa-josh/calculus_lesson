"""Day-length data and the equations fitted to it."""

import csv
import math
import random
from datetime import date
from pathlib import Path

DATA_FILE = Path(__file__).resolve().parent.parent / "data" / "day_length.csv"
DAYS = 365
OBSERVATIONS = 30
DAYS_FROM_SEASON_START = 5
# Spring equinox, summer solstice, fall equinox, winter solstice.
SEASON_STARTS = [date(2025, 3, 20), date(2025, 6, 20), date(2025, 9, 22), date(2025, 12, 21)]
DAY_NUMBERS = range(1, DAYS + 1)  # day 1 is January 1


def load_cities():
    """Return {city: [minutes for day 1, day 2, ... day 365]}."""
    cities = {}
    with DATA_FILE.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            cities.setdefault(row["city"], []).append(float(row["day_length_minutes"]))
    for city, minutes in cities.items():
        if len(minutes) != DAYS:
            raise ValueError(f"{city} has {len(minutes)} days in {DATA_FILE}, expected {DAYS}")
    return cities


def pick_observation_days():
    """Pick 30 random days, none close to a solstice or an equinox."""
    seasons = [day.timetuple().tm_yday for day in SEASON_STARTS]
    allowed = [
        day for day in DAY_NUMBERS
        if all(abs(day - season) > DAYS_FROM_SEASON_START for season in seasons)
    ]
    return sorted(random.sample(allowed, OBSERVATIONS))


def daily_change(minutes):
    """Real minutes gained per day, measured from the day before to the day after."""
    last = len(minutes) - 1
    changes = []
    for i in range(len(minutes)):
        before, after = max(i - 1, 0), min(i + 1, last)
        changes.append((minutes[after] - minutes[before]) / (after - before))
    return changes


def solve(matrix, values):
    """Solve a small set of linear equations by elimination."""
    size = len(values)
    rows = [row[:] + [value] for row, value in zip(matrix, values)]
    for i in range(size):
        pivot = max(range(i, size), key=lambda k: abs(rows[k][i]))
        rows[i], rows[pivot] = rows[pivot], rows[i]
        for k in range(size):
            if k != i:
                factor = rows[k][i] / rows[i][i]
                rows[k] = [a - factor * b for a, b in zip(rows[k], rows[i])]
    return [rows[i][size] / rows[i][i] for i in range(size)]


def least_squares(terms, minutes):
    """Return the best multiplier for each term, where each term is a function of day."""
    columns = [[term(day) for day in DAY_NUMBERS] for term in terms]
    matrix = [[sum(a * b for a, b in zip(p, q)) for q in columns] for p in columns]
    return solve(matrix, [sum(a * y for a, y in zip(p, minutes)) for p in columns])


def evaluate(terms, multipliers):
    return [sum(m * term(day) for m, term in zip(multipliers, terms)) for day in DAY_NUMBERS]


def describe(name, fitted_name, basic_curve, fitted_curve):
    """Describe an equation before and after fitting.

    Before fitting, it is a first guess: centered on a 12-hour day and a little
    too flat. That gives the student something to improve with the Fit button.
    """
    average = sum(basic_curve) / DAYS
    return {
        "name": name,
        "fittedName": fitted_name,
        "guess": [720 + 0.9 * (value - average) for value in basic_curve],
        "curve": fitted_curve,
    }


def fit_linear(minutes):
    terms = [lambda d: 1, lambda d: d / DAYS]
    curve = evaluate(terms, least_squares(terms, minutes))
    return describe("Linear", "Fitted line", curve, curve)


def fit_parabola(minutes):
    terms = [lambda d: 1, lambda d: d / DAYS, lambda d: (d / DAYS) ** 2]
    curve = evaluate(terms, least_squares(terms, minutes))
    return describe("Parabola", "Fitted parabola", curve, curve)


def fit_sine(minutes):
    """Fit one big yearly wave plus two tiny ones.

    One wave alone misses by up to 8 minutes. The tiny waves bring every day
    within about half a minute.
    """
    turn = 2 * math.pi / DAYS
    terms, slopes = [lambda d: 1], [lambda d: 0]
    for k in (1, 2, 3):
        terms += [lambda d, w=k * turn: math.sin(w * d), lambda d, w=k * turn: math.cos(w * d)]
        slopes += [
            lambda d, w=k * turn: w * math.cos(w * d),
            lambda d, w=k * turn: -w * math.sin(w * d),
        ]
    multipliers = least_squares(terms, minutes)
    one_wave = evaluate(terms[:3], multipliers[:3])
    sine = describe("Sine", "Fitted sine", one_wave, evaluate(terms, multipliers))
    return {**sine, "derivative": evaluate(slopes, multipliers)}


def build_lesson(minutes):
    """Everything the page needs for one city."""
    spring, summer, fall, winter = (day.timetuple().tm_yday for day in SEASON_STARTS)
    return {
        "minutes": minutes,
        "changes": daily_change(minutes),
        "equations": {
            "linear": fit_linear(minutes),
            "parabola": fit_parabola(minutes),
            "sine": fit_sine(minutes),
        },
        "seasons": {"spring": spring, "summer": summer, "fall": fall, "winter": winter},
    }
