import unittest

from pydantic import ValidationError

from app.schemas import TrustedContactWrite


class TrustedContactWriteTests(unittest.TestCase):
    def setUp(self):
        self.contact_data = {
            "name": "  Alex  ",
            "relationship": "  Amistad  ",
            "phone": "+52 (55) 1234-5678",
            "note": "  Escucharme un momento  ",
        }

    def test_trims_fields_and_normalizes_international_phone(self):
        contact = TrustedContactWrite(**self.contact_data)

        self.assertEqual(contact.name, "Alex")
        self.assertEqual(contact.relationship, "Amistad")
        self.assertEqual(contact.phone, "+525512345678")
        self.assertEqual(contact.note, "Escucharme un momento")

    def test_rejects_phone_without_country_code(self):
        data = {**self.contact_data, "phone": "5551234567"}

        with self.assertRaises(ValidationError):
            TrustedContactWrite(**data)

    def test_rejects_phone_outside_e164_digit_limit(self):
        data = {**self.contact_data, "phone": "+1234567"}

        with self.assertRaises(ValidationError):
            TrustedContactWrite(**data)

    def test_rejects_blank_required_fields(self):
        data = {**self.contact_data, "name": "   "}

        with self.assertRaises(ValidationError):
            TrustedContactWrite(**data)

    def test_allows_an_empty_optional_note(self):
        data = {**self.contact_data, "note": "   "}

        self.assertEqual(TrustedContactWrite(**data).note, "")


if __name__ == "__main__":
    unittest.main()
