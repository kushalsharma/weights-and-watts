"""A month's occupancy, for the owner's weekly email."""
from datetime import date
from .dates import days_between, nights


def occupancy(stays: list[tuple[date, date]], first: date, last: date) -> dict[date, int]:
    """Rooms taken on each date from first to last, both included."""
    counts = {d: 0 for d in days_between(first, last)}
    for check_in, check_out in stays:
        for night in nights(check_in, check_out):
            if night in counts:
                counts[night] += 1
    return counts
