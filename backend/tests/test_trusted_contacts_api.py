import os
import unittest

from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "trusted-contact-tests-only"
os.environ["CONTACTS_ENCRYPTION_KEY"] = Fernet.generate_key().decode("ascii")

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.contact_encryption import decrypt_contact_value
from app.database import Base
from app.routes.trusted_contacts import (
    create_trusted_contact,
    delete_trusted_contact,
    list_trusted_contacts,
    update_trusted_contact,
)
from app.schemas import TrustedContactWrite


class TrustedContactsApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.session = sessionmaker(bind=self.engine)()
        self.user = models.User(
            email="owner@example.com",
            username="contact_owner",
            hashed_password="not-used",
        )
        self.other_user = models.User(
            email="other@example.com",
            username="contact_other",
            hashed_password="not-used",
        )
        self.session.add_all([self.user, self.other_user])
        self.session.commit()
        self.contact_data = TrustedContactWrite(
            name="Alex",
            relationship="Amistad",
            phone="+52 (55) 1234-5678",
            note="Escucharme",
        )

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def create_contact(self, data=None, user=None):
        return create_trusted_contact(
            contact_data=data or self.contact_data,
            current_user=user or self.user,
            db=self.session,
        )

    def test_create_encrypts_fields_and_lists_only_owner_contacts(self):
        saved = self.create_contact()
        stored = self.session.query(models.TrustedContact).one()

        self.assertEqual(saved.name, "Alex")
        self.assertEqual(saved.phone, "+525512345678")
        self.assertNotIn("Alex", stored.name_ciphertext)
        self.assertNotIn("+525512345678", stored.phone_ciphertext)
        self.assertEqual(decrypt_contact_value(stored.note_ciphertext), "Escucharme")
        self.assertEqual(list_trusted_contacts(self.user, self.session), [saved])
        self.assertEqual(list_trusted_contacts(self.other_user, self.session), [])

    def test_enforces_three_contacts_and_reuses_freed_slots(self):
        contacts = [self.create_contact() for _ in range(3)]

        self.assertEqual([contact.slot for contact in contacts], [1, 2, 3])
        with self.assertRaises(HTTPException) as error:
            self.create_contact()
        self.assertEqual(error.exception.status_code, 409)

        delete_trusted_contact(contacts[1].id, self.user, self.session)
        replacement = self.create_contact()
        self.assertEqual(replacement.slot, 2)

    def test_update_and_delete_reject_other_users_contact(self):
        contact = self.create_contact()

        with self.assertRaises(HTTPException) as update_error:
            update_trusted_contact(
                contact.id,
                self.contact_data,
                self.other_user,
                self.session,
            )
        self.assertEqual(update_error.exception.status_code, 404)

        with self.assertRaises(HTTPException) as delete_error:
            delete_trusted_contact(contact.id, self.other_user, self.session)
        self.assertEqual(delete_error.exception.status_code, 404)
        self.assertEqual(len(list_trusted_contacts(self.user, self.session)), 1)

    def test_update_reencrypts_changed_fields(self):
        contact = self.create_contact()
        updated = update_trusted_contact(
            contact.id,
            TrustedContactWrite(
                name="Sam",
                relationship="Familiar",
                phone="+1 202 555 0134",
                note="Llamarme",
            ),
            self.user,
            self.session,
        )

        self.assertEqual(updated.name, "Sam")
        self.assertEqual(updated.phone, "+12025550134")


if __name__ == "__main__":
    unittest.main()
