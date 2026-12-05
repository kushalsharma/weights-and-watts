"""Date helpers for a small room-booking tool."""
from datetime import date, timedelta


def nights(check_in: date, check_out: date) -> list[date]:
    """The nights of a stay: every date from check-in up to the day before check-out."""
    days = (check_out - check_in).days
    return [check_in + timedelta(days=i) for i in range(days)]


def days_between(start: date, end: date) -> list[date]:
    """Every calendar date from start to end, both included."""
    count = (end - start).days
    return [start + timedelta(days=i) for i in range(count + 1)]


def overlaps(a_in: date, a_out: date, b_in: date, b_out: date) -> bool:
    """Whether two stays share at least one night."""
    return bool(set(nights(a_in, a_out)) & set(nights(b_in, b_out)))
