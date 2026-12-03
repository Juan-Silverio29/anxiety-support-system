import unittest

from pydantic import ValidationError

from app.schemas import BreathingSessionCreate, MoodLogCreate, UserCreate


class UserCreateTests(unittest.TestCase):
    def setUp(self):
        self.user_data = {
            "email": "demo@example.com",
            "username": "demo_user",
            "password": "secure-password",
            "password_confirm": "secure-password",
        }

    def test_accepts_matching_passwords(self):
        user = UserCreate(**self.user_data)

        self.assertEqual(user.username, "demo_user")

    def test_rejects_mismatched_passwords(self):
        data = {**self.user_data, "password_confirm": "different-password"}

        with self.assertRaises(ValidationError):
            UserCreate(**data)

    def test_rejects_short_usernames(self):
        data = {**self.user_data, "username": "ab"}

        with self.assertRaises(ValidationError):
            UserCreate(**data)

    def test_rejects_usernames_over_database_limit(self):
        data = {**self.user_data, "username": "u" * 101}

        with self.assertRaises(ValidationError):
            UserCreate(**data)


class MoodLogCreateTests(unittest.TestCase):
    def test_rejects_intensity_outside_scale(self):
        with self.assertRaises(ValidationError):
            MoodLogCreate(intensity_level=11)

    def test_rejects_notes_over_limit(self):
        with self.assertRaises(ValidationError):
            MoodLogCreate(intensity_level=5, notes="x" * 2001)


class BreathingSessionCreateTests(unittest.TestCase):
    def test_rejects_duration_outside_supported_range(self):
        with self.assertRaises(ValidationError):
            BreathingSessionCreate(duration_seconds=30)


if __name__ == "__main__":
    unittest.main()
