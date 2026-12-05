import unittest
from datetime import date
from bookings.dates import nights, days_between, overlaps
from bookings.report import occupancy


class Dates(unittest.TestCase):
    def test_nights(self):
        self.assertEqual(nights(date(2026, 3, 1), date(2026, 3, 4)),
                         [date(2026, 3, 1), date(2026, 3, 2), date(2026, 3, 3)])

    def test_days_between_includes_both_ends(self):
        self.assertEqual(days_between(date(2026, 3, 30), date(2026, 4, 2)),
                         [date(2026, 3, 30), date(2026, 3, 31), date(2026, 4, 1), date(2026, 4, 2)])

    def test_single_day(self):
        self.assertEqual(days_between(date(2026, 5, 5), date(2026, 5, 5)), [date(2026, 5, 5)])

    def test_overlap(self):
        self.assertTrue(overlaps(date(2026, 3, 1), date(2026, 3, 4), date(2026, 3, 3), date(2026, 3, 6)))
        self.assertFalse(overlaps(date(2026, 3, 1), date(2026, 3, 4), date(2026, 3, 4), date(2026, 3, 6)))

    def test_occupancy_counts_the_last_day(self):
        stays = [(date(2026, 3, 1), date(2026, 3, 4)), (date(2026, 3, 3), date(2026, 3, 6))]
        counts = occupancy(stays, date(2026, 3, 1), date(2026, 3, 5))
        self.assertEqual(counts[date(2026, 3, 3)], 2)
        self.assertEqual(counts[date(2026, 3, 5)], 1)


if __name__ == "__main__":
    unittest.main()
