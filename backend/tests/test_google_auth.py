import os
import unittest
from unittest.mock import patch

from cryptography.fernet import Fernet

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "google-auth-tests-only")
os.environ.setdefault("CONTACTS_ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))

from fastapi import HTTPException, Response
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models
from app.database import Base
from app.routes import auth as auth_routes
from app.schemas import GoogleAuthRequest


class GoogleAuthTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()
        self.settings_patch = patch.multiple(
            auth_routes.settings,
            GOOGLE_CLIENT_ID="test-google-client-id",
            AUTH_COOKIE_ENABLED=False,
        )
        self.settings_patch.start()

    def tearDown(self):
        self.settings_patch.stop()
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def call_google_login(self, claims):
        with patch.object(
            auth_routes.id_token,
            "verify_oauth2_token",
            return_value=claims,
        ) as verify_token:
            result = auth_routes.login_with_google(
                GoogleAuthRequest(credential="signed-google-id-token"),
                Response(),
                self.session,
            )
        verify_token.assert_called_once()
        self.assertEqual(
            verify_token.call_args.kwargs["audience"],
            "test-google-client-id",
        )
        return result

    def test_creates_verified_google_account_as_regular_user(self):
        result = self.call_google_login(
            {"email": "new.person@example.com", "email_verified": True}
        )

        user = self.session.query(models.User).one()
        self.assertEqual(user.email, "new.person@example.com")
        self.assertEqual(user.role, "user")
        self.assertTrue(user.is_active)
        # El nombre visible debe ser amigable, no un identificador interno.
        self.assertFalse(user.username.startswith("google_"))
        self.assertEqual(user.username, "New Person")
        self.assertEqual(result["token_type"], "bearer")
        self.assertTrue(result["access_token"])

    def test_uses_given_name_when_present(self):
        self.call_google_login(
            {
                "email": "ana.lopez@example.com",
                "email_verified": True,
                "given_name": "Ana",
            }
        )

        user = self.session.query(models.User).one()
        self.assertEqual(user.username, "Ana")

    def test_appends_suffix_when_username_already_taken(self):
        self.session.add(
            models.User(
                email="other@example.com",
                username="New Person",
                hashed_password="x",
                is_active=True,
            )
        )
        self.session.commit()

        self.call_google_login(
            {"email": "new.person@example.com", "email_verified": True}
        )

        created = (
            self.session.query(models.User)
            .filter(models.User.email == "new.person@example.com")
            .one()
        )
        self.assertEqual(created.username, "New Person_2")

    def test_migrates_legacy_google_username_on_next_login(self):
        self.session.add(
            models.User(
                email="legacy@example.com",
                username="google_5a4f82d32b0e4236824ed9feec9c68e1",
                hashed_password="x",
                is_active=True,
            )
        )
        self.session.commit()

        self.call_google_login(
            {
                "email": "legacy@example.com",
                "email_verified": True,
                "given_name": "Legacy",
            }
        )

        user = self.session.query(models.User).one()
        self.assertEqual(user.username, "Legacy")

    def test_signs_in_existing_account_without_changing_its_role(self):
        existing_user = models.User(
            email="owner@example.com",
            username="platform_owner",
            hashed_password="existing-password-hash",
            role="admin",
            is_active=True,
        )
        self.session.add(existing_user)
        self.session.commit()

        result = self.call_google_login(
            {"email": "OWNER@example.com", "email_verified": True}
        )

        self.assertEqual(self.session.query(models.User).count(), 1)
        self.assertEqual(existing_user.role, "admin")
        self.assertEqual(result["token_type"], "bearer")

    def test_rejects_unverified_google_email(self):
        with self.assertRaises(HTTPException) as error:
            self.call_google_login(
                {"email": "unverified@example.com", "email_verified": False}
            )

        self.assertEqual(error.exception.status_code, 401)
        self.assertEqual(self.session.query(models.User).count(), 0)

    def test_rejects_invalid_id_token(self):
        with patch.object(
            auth_routes.id_token,
            "verify_oauth2_token",
            side_effect=ValueError("invalid token"),
        ):
            with self.assertRaises(HTTPException) as error:
                auth_routes.login_with_google(
                    GoogleAuthRequest(credential="invalid"),
                    Response(),
                    self.session,
                )

        self.assertEqual(error.exception.status_code, 401)
        self.assertEqual(self.session.query(models.User).count(), 0)


if __name__ == "__main__":
    unittest.main()
