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


def number(value):
    """Format with four significant figures, never in scientific notation."""
    decimals = 3 - math.floor(math.log10(abs(value))) if value else 0
    return f"{value:.{max(decimals, 0)}f}"


def signed(value):
    return f"{'−' if value < 0 else '+'} {number(abs(value))}"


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


def fit_linear(minutes):
    a, b = least_squares([lambda d: 1, lambda d: d], minutes)
    return {
        "name": "Linear",
        "equation": [f"minutes = {number(a)} {signed(b)} × day"],
        "curve": [a + b * d for d in DAY_NUMBERS],
    }


def fit_parabola(minutes):
    # Dividing by DAYS keeps the numbers a similar size, which keeps the math accurate.
    a, b, c = least_squares([lambda d: 1, lambda d: d / DAYS, lambda d: (d / DAYS) ** 2], minutes)
    b, c = b / DAYS, c / DAYS**2
    return {
        "name": "Parabola",
        "equation": [f"minutes = {number(a)} {signed(b)} × day {signed(c)} × day²"],
        "curve": [a + b * d + c * d * d for d in DAY_NUMBERS],
    }


def fit_exponential(minutes):
    def best_start(rate):
        growth = [math.exp(rate * d) for d in DAY_NUMBERS]
        return sum(g * y for g, y in zip(growth, minutes)) / sum(g * g for g in growth)

    def error(rate):
        start = best_start(rate)
        return sum((start * math.exp(rate * d) - y) ** 2 for d, y in zip(DAY_NUMBERS, minutes))

    # Narrow in on the growth rate with the smallest error.
    low, high = -0.005, 0.005
    for _ in range(60):
        third = (high - low) / 3
        if error(low + third) < error(high - third):
            high -= third
        else:
            low += third
    rate = (low + high) / 2
    start = best_start(rate)
    exponent = f"{'−' if rate < 0 else ''}{number(abs(rate))}"
    return {
        "name": "Exponential",
        "equation": [f"minutes = {number(start)} × e^({exponent} × day)"],
        "curve": [start * math.exp(rate * d) for d in DAY_NUMBERS],
    }


def fit_sine(minutes):
    """Fit one big yearly wave plus two tiny ones.

    One wave alone misses by up to 8 minutes. The tiny waves bring every day
    within about half a minute.
    """
    turn = 2 * math.pi / DAYS
    terms = [lambda d: 1]
    for k in (1, 2, 3):
        terms.append(lambda d, k=k: math.sin(k * turn * d))
        terms.append(lambda d, k=k: math.cos(k * turn * d))
    average, *pairs = least_squares(terms, minutes)

    waves = []  # (waves per year, height, day the wave starts)
    for k in (1, 2, 3):
        a, b = pairs[2 * k - 2], pairs[2 * k - 1]
        waves.append((k, math.hypot(a, b), (math.atan2(-b, a) / (k * turn)) % (DAYS / k)))

    def wave_text(kind, k, start):
        return f"{kind}({2 * k}π × (day − {start:.1f}) / {DAYS})"

    return {
        "name": "Sine",
        "equation": [f"minutes = {number(average)}"]
        + [f"+ {number(h)} × {wave_text('sin', k, s)}" for k, h, s in waves],
        "curve": [
            average + sum(h * math.sin(k * turn * (d - s)) for k, h, s in waves)
            for d in DAY_NUMBERS
        ],
        "derivativeEquation": [
            f"{'change =' if k == 1 else '+'} {number(h * k * turn)} × {wave_text('cos', k, s)}"
            for k, h, s in waves
        ],
        "derivativeCurve": [
            sum(h * k * turn * math.cos(k * turn * (d - s)) for k, h, s in waves)
            for d in DAY_NUMBERS
        ],
    }


def find_landmarks(minutes, derivative):
    """Return the day numbers that get labels on the last tab."""
    shortest, longest = minutes.index(min(minutes)), minutes.index(max(minutes))
    middle = (minutes[shortest] + minutes[longest]) / 2

    def closest_to_middle(days):
        return min(days, key=lambda i: abs(minutes[i] - middle)) + 1

    return {
        "longest": longest + 1,
        "shortest": shortest + 1,
        "middleSpring": closest_to_middle(range(longest)),
        "middleFall": closest_to_middle(range(longest, DAYS)),
        "fastestGain": derivative.index(max(derivative)) + 1,
        "fastestLoss": derivative.index(min(derivative)) + 1,
    }


def build_lesson(minutes):
    """Everything the page needs for one city."""
    sine = fit_sine(minutes)
    return {
        "minutes": minutes,
        "changes": daily_change(minutes),
        "equations": {
            "linear": fit_linear(minutes),
            "exponential": fit_exponential(minutes),
            "parabola": fit_parabola(minutes),
            "sine": sine,
        },
        "landmarks": find_landmarks(minutes, sine["derivativeCurve"]),
    }
