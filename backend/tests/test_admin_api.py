import os
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "admin-tests-only"
os.environ["CONTACTS_ENCRYPTION_KEY"] = Fernet.generate_key().decode("ascii")

from fastapi import HTTPException, Response
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from starlette.requests import Request

from app import auth, models
from app.database import Base
from app.routes import admin
from app.routes import auth as auth_routes
from app.routes.admin import (
    create_support_resource,
    get_admin_metrics,
    list_support_resources,
    list_users,
    set_support_resource_status,
    set_user_status,
    update_support_resource,
)
from app.routes.support_resources import list_active_support_resources
from app.routes.auth import login
from app.schemas import LoginRequest, SupportResourceWrite, SupportResourceStatusUpdate, UserStatusUpdate


class AdminApiTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()
        self.admin_user = models.User(
            email="admin@example.com",
            username="admin_user",
            hashed_password="not-used",
            role="admin",
            is_active=True,
        )
        self.user = models.User(
            email="user@example.com",
            username="regular_user",
            hashed_password="not-used",
            role="user",
            is_active=True,
        )
        self.session.add_all([self.admin_user, self.user])
        self.session.commit()

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def add_user_with_mood(self, intensity_values, *, is_active=True, timestamp=None):
        suffix = uuid4().hex[:12]
        user = models.User(
            email=f"{suffix}@example.com",
            username=f"u_{suffix}",
            hashed_password="not-used",
            role="user",
            is_active=is_active,
        )
        self.session.add(user)
        self.session.flush()
        for intensity in intensity_values:
            self.session.add(
                models.MoodLog(
                    user_id=user.id,
                    intensity_level=intensity,
                    timestamp=timestamp or datetime.now(timezone.utc),
                )
            )
        self.session.commit()
        return user

    def test_admin_router_requires_admin_and_user_listing_is_minimal(self):
        protected_dependencies = [dependency.dependency for dependency in admin.router.dependencies]
        self.assertIn(auth.require_admin, protected_dependencies)

        with self.assertRaises(HTTPException) as error:
            auth.require_admin(self.user)
        self.assertEqual(error.exception.status_code, 403)
        self.assertIs(auth.require_admin(self.admin_user), self.admin_user)

        page = list_users(skip=0, limit=50, db=self.session)
        self.assertEqual(page.total, 2)
        self.assertEqual(
            set(page.items[0].model_dump()),
            {"id", "email", "created_at", "is_active", "role"},
        )

    def test_metrics_suppress_small_cohorts_and_return_only_aggregate_data(self):
        for _ in range(18):
            self.add_user_with_mood([8])
        self.add_user_with_mood([10, 2])
        self.add_user_with_mood([10], is_active=False)

        suppressed = get_admin_metrics(self.session)
        self.assertTrue(suppressed.elevated_average_suppressed)
        self.assertIsNone(suppressed.elevated_average_percentage)
        self.assertEqual(suppressed.enabled_accounts, 21)

        self.add_user_with_mood([8])
        visible = get_admin_metrics(self.session)
        self.assertFalse(visible.elevated_average_suppressed)
        self.assertEqual(visible.elevated_average_percentage, 95.0)
        self.assertAlmostEqual(visible.average_records_per_week, 4.9)
        self.assertNotIn("user_id", visible.model_dump())

    def test_deactivation_revokes_existing_tokens_and_blocks_login(self):
        updated = set_user_status(
            user_id=self.user.id,
            status_update=UserStatusUpdate(is_active=False),
            current_admin=self.admin_user,
            db=self.session,
        )
        self.assertFalse(updated.is_active)

        token = auth.create_access_token({"sub": str(self.user.id)})
        request = Request({"type": "http", "method": "GET", "path": "/", "headers": []})
        with self.Session() as db:
            with self.assertRaises(HTTPException) as error:
                auth.get_current_user(request, token, db)
            self.assertEqual(error.exception.status_code, 401)
            with self.assertRaises(HTTPException) as login_error:
                login(LoginRequest(email=self.user.email, password="irrelevant"), Response(), db)
            self.assertEqual(login_error.exception.status_code, 401)

    def test_cookie_login_issues_http_only_secure_cookie_and_logout_expires_it(self):
        response = Response()
        with patch.object(auth.settings, "AUTH_COOKIE_ENABLED", True):
            with patch.object(auth, "verify_password", return_value=True):
                result = auth_routes.login(
                    LoginRequest(email=self.user.email, password="irrelevant"),
                    response,
                    self.session,
                )

            self.assertIsNone(result["access_token"])
            set_cookie = response.headers["set-cookie"].lower()
            self.assertIn("httponly", set_cookie)
            self.assertIn("secure", set_cookie)
            self.assertIn("samesite=lax", set_cookie)

            cookie_pair = response.headers["set-cookie"].split(";", 1)[0]
            request = Request({
                "type": "http",
                "method": "GET",
                "path": "/api/auth/me",
                "headers": [(b"cookie", cookie_pair.encode("ascii"))],
            })
            self.assertEqual(
                auth.get_current_user(request, None, self.session).id,
                self.user.id,
            )

            logout_response = Response()
            auth_routes.logout(logout_response)
            self.assertEqual(logout_response.status_code, 204)
            self.assertIn("max-age=0", logout_response.headers["set-cookie"].lower())

    def test_admin_cannot_deactivate_self(self):
        with self.assertRaises(HTTPException) as error:
            set_user_status(
                user_id=self.admin_user.id,
                status_update=UserStatusUpdate(is_active=False),
                current_admin=self.admin_user,
                db=self.session,
            )
        self.assertEqual(error.exception.status_code, 409)

    def test_support_resource_crud_and_public_filter(self):
        resource = create_support_resource(
            SupportResourceWrite(
                name="Línea de prueba",
                phone="+52 55 1111 2222",
                hours="24/7",
                country_region="México",
            ),
            db=self.session,
        )
        self.assertTrue(resource.is_active)
        self.assertEqual(len(list_support_resources(self.session)), 1)
        self.assertEqual(len(list_active_support_resources(self.session)), 1)

        updated = update_support_resource(
            resource.id,
            SupportResourceWrite(
                name="Línea actualizada",
                phone="911",
                hours="Siempre",
                country_region="México",
            ),
            self.session,
        )
        self.assertEqual(updated.name, "Línea actualizada")

        deactivated = set_support_resource_status(
            resource.id,
            SupportResourceStatusUpdate(is_active=False),
            self.session,
        )
        self.assertFalse(deactivated.is_active)
        self.assertEqual(list_active_support_resources(self.session), [])

    def test_metrics_ignore_records_older_than_thirty_days(self):
        self.add_user_with_mood(
            [10],
            timestamp=datetime.now(timezone.utc) - timedelta(days=31),
        )
        self.add_user_with_mood(
            [10],
            timestamp=datetime.now(timezone.utc) + timedelta(days=1),
        )

        metrics = get_admin_metrics(self.session)
        self.assertTrue(metrics.elevated_average_suppressed)
        self.assertEqual(metrics.average_records_per_week, 0.0)


if __name__ == "__main__":
    unittest.main()
