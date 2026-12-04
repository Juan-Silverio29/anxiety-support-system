import os
import unittest
import unittest.mock
from uuid import uuid4

from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "feedback-survey-tests-only"
os.environ["CONTACTS_ENCRYPTION_KEY"] = Fernet.generate_key().decode("ascii")

from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import auth, database, models
from app.database import Base
from app.migrations import migrate_feature_constraints
from app.main import app
from app.routes.feedback import list_feedback, submit_feedback, update_feedback_status
from app.routes.pulse_surveys import (
    create_survey,
    get_active_survey,
    list_surveys,
    submit_survey_vote,
    update_survey_status,
)
from app.routes import feedback as feedback_routes
from app.routes import pulse_surveys as pulse_survey_routes
from app.schemas import (
    FeedbackCreate,
    FeedbackStatusUpdate,
    PulseSurveyCreate,
    PulseSurveyStatusUpdate,
    PulseSurveyVoteCreate,
)
from app.seed_data import _ensure_single_active_admin


class FeedbackAndSurveyTests(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine)
        self.session = self.Session()
        suffix = uuid4().hex[:12]
        self.user = models.User(
            email=f"user-{suffix}@example.com",
            username=f"user_{suffix}",
            hashed_password="not-used",
            role="user",
            is_active=True,
        )
        self.admin = models.User(
            email=f"admin-{suffix}@example.com",
            username=f"admin_{suffix}",
            hashed_password="not-used",
            role="admin",
            is_active=True,
        )
        self.session.add_all([self.user, self.admin])
        self.session.commit()

    def tearDown(self):
        self.session.close()
        Base.metadata.drop_all(bind=self.engine)
        self.engine.dispose()

    def test_feedback_is_anonymous_by_default_and_admin_can_filter_and_resolve(self):
        receipt = submit_feedback(
            FeedbackCreate(
                category="Sugerencia de mejora",
                message="Me gustaría guardar mis prácticas favoritas.",
            ),
            current_user=self.user,
            db=self.session,
        )
        stored = self.session.query(models.UserFeedback).one()
        self.assertIsNone(stored.contact_email)
        self.assertFalse(hasattr(stored, "user_id"))
        self.assertEqual(receipt.id, stored.id)

        page = list_feedback(
            category="Sugerencia de mejora",
            status_filter="pending",
            skip=0,
            limit=50,
            db=self.session,
        )
        self.assertEqual(page.total, 1)
        self.assertIsNone(page.items[0].contact_email)

        updated = update_feedback_status(
            receipt.id,
            FeedbackStatusUpdate(status="resolved"),
            self.session,
        )
        self.assertEqual(updated.status, "resolved")
        self.assertEqual(
            list_feedback(
                category=None,
                status_filter="pending",
                skip=0,
                limit=50,
                db=self.session,
            ).total,
            0,
        )

    def test_feedback_only_stores_email_when_user_explicitly_provides_it(self):
        submit_feedback(
            FeedbackCreate(
                category="Comentario general",
                message="Quiero recibir una respuesta sobre esta sugerencia.",
                contact_email=self.user.email,
            ),
            current_user=self.user,
            db=self.session,
        )
        stored = self.session.query(models.UserFeedback).one()
        self.assertEqual(stored.contact_email, self.user.email)

    def test_survey_vote_is_once_per_user_and_admin_results_are_aggregated(self):
        survey = create_survey(
            PulseSurveyCreate(
                question="¿Qué tan útil te resultó la aplicación esta semana?",
                options=["1", "2", "3", "4", "5"],
            ),
            self.session,
        )
        active = get_active_survey(current_user=self.user, db=self.session)
        self.assertEqual(active.id, survey.id)
        self.assertFalse(active.has_voted)

        submit_survey_vote(
            survey.id,
            PulseSurveyVoteCreate(answer="5"),
            current_user=self.user,
            db=self.session,
        )
        self.assertTrue(get_active_survey(current_user=self.user, db=self.session).has_voted)

        with self.assertRaises(HTTPException) as error:
            submit_survey_vote(
                survey.id,
                PulseSurveyVoteCreate(answer="5"),
                current_user=self.user,
                db=self.session,
            )
        self.assertEqual(error.exception.status_code, 409)

        result = list_surveys(limit=50, db=self.session)[0]
        self.assertEqual(result.total_votes, 1)
        self.assertEqual(result.results[-1].votes, 1)
        self.assertEqual(result.results[-1].percentage, 100.0)
        self.assertNotIn("user_id", result.model_dump())

    def test_only_one_survey_can_be_active(self):
        first = create_survey(
            PulseSurveyCreate(question="¿Te sirvió el seguimiento?", options=["Sí", "No"]),
            self.session,
        )
        second = create_survey(
            PulseSurveyCreate(question="¿Qué prefieres probar?", options=["Audio", "Texto"]),
            self.session,
        )
        self.assertFalse(
            self.session.query(models.PulseSurvey)
            .filter(models.PulseSurvey.id == first.id)
            .one()
            .is_active
        )
        self.assertTrue(
            self.session.query(models.PulseSurvey)
            .filter(models.PulseSurvey.id == second.id)
            .one()
            .is_active
        )

        updated = update_survey_status(
            first.id,
            PulseSurveyStatusUpdate(is_active=True),
            self.session,
        )
        self.assertTrue(updated.is_active)
        self.assertFalse(
            self.session.query(models.PulseSurvey)
            .filter(models.PulseSurvey.id == second.id)
            .one()
            .is_active
        )

    def test_initial_admin_promotes_designated_account_and_demotes_existing_admin(self):
        original_admin = self.admin
        designated_user = self.user

        _ensure_single_active_admin(
            self.session,
            designated_user.email,
            None,
        )

        self.session.refresh(original_admin)
        self.session.refresh(designated_user)
        self.assertEqual(designated_user.role, "admin")
        self.assertTrue(designated_user.is_active)
        self.assertEqual(original_admin.role, "user")

    def test_initial_admin_can_create_account_with_password_when_absent(self):
        email = f"owner-{uuid4().hex[:12]}@example.com"
        _ensure_single_active_admin(self.session, email, "long-enough-password")

        owner = self.session.query(models.User).filter_by(email=email).one()
        self.assertEqual(owner.role, "admin")
        self.assertTrue(owner.is_active)
        self.assertTrue(auth.verify_password("long-enough-password", owner.hashed_password))

    def test_initial_admin_requires_password_when_account_does_not_exist(self):
        with self.assertRaisesRegex(RuntimeError, "INITIAL_ADMIN_PASSWORD"):
            _ensure_single_active_admin(
                self.session,
                f"missing-{uuid4().hex[:12]}@example.com",
                None,
            )
        self.assertEqual(self.session.query(models.User).count(), 2)

    def test_database_index_prevents_a_second_active_admin(self):
        _ensure_single_active_admin(self.session, self.user.email, None)
        migrate_feature_constraints(self.engine)
        second_admin = models.User(
            email=f"second-{uuid4().hex[:12]}@example.com",
            username=f"second_{uuid4().hex[:12]}",
            hashed_password="not-used",
            role="admin",
            is_active=True,
        )
        self.session.add(second_admin)
        with self.assertRaises(IntegrityError):
            self.session.commit()
        self.session.rollback()

    # ===== Flujo de usuario completo (HTTP), espejo de FeedbackAndPulse.jsx =====

    def _make_http_client(self):
        engine = create_engine(
            "sqlite://",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
        )
        Base.metadata.create_all(bind=engine)
        http_session = sessionmaker(bind=engine)

        def override_get_db():
            db = http_session()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[database.get_db] = override_get_db
        client = TestClient(app)
        self.addCleanup(app.dependency_overrides.pop, database.get_db, None)
        self.addCleanup(engine.dispose)
        return client

    def test_user_flow_submit_feedback_anonymous_matches_frontend_payload(self):
        """Envía el JSON exacto que FeedbackAndPulse.jsx manda en modo anónimo."""
        client = self._make_http_client()
        register = client.post("/api/auth/register", json={
            "email": f"flow-{uuid4().hex[:10]}@example.com",
            "username": f"flow_{uuid4().hex[:10]}",
            "password": "secret-password-123",
            "password_confirm": "secret-password-123",
        })
        self.assertEqual(register.status_code, 200, register.text)

        login = client.post("/api/auth/login", json={
            "email": register.json()["email"],
            "password": "secret-password-123",
        })
        self.assertEqual(login.status_code, 200, login.text)
        token = login.json()["access_token"]

        payload = {
            "category": "Sugerencia de mejora",
            "message": "Me gustaria guardar mis practicas favoritas.",
            "contact_email": None,
        }
        response = client.post(
            "/api/feedback/",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(response.status_code, 201, response.text)
        self.assertIn("id", response.json())
        self.assertIn("created_at", response.json())

    def test_user_flow_submit_feedback_with_email_matches_frontend_payload(self):
        """Envía el JSON exacto del flujo con correo para seguimiento."""
        client = self._make_http_client()
        register = client.post("/api/auth/register", json={
            "email": f"flow-{uuid4().hex[:10]}@example.com",
            "username": f"flow_{uuid4().hex[:10]}",
            "password": "secret-password-123",
            "password_confirm": "secret-password-123",
        })
        self.assertEqual(register.status_code, 200, register.text)
        email = register.json()["email"]

        login = client.post("/api/auth/login", json={
            "email": email,
            "password": "secret-password-123",
        })
        self.assertEqual(login.status_code, 200, login.text)
        token = login.json()["access_token"]

        payload = {
            "category": "Comentario general",
            "message": "Quiero recibir una respuesta sobre esta sugerencia.",
            "contact_email": email,
        }
        response = client.post(
            "/api/feedback/",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(response.status_code, 201, response.text)

    def test_google_account_can_submit_feedback_after_oauth_login(self):
        """Una cuenta creada por login con Google (sin password) puede enviar
        comentarios usando su token Bearer, como en producción."""
        client = self._make_http_client()
        google_email = f"google-{uuid4().hex[:10]}@example.com"
        import app.routes.auth as auth_routes
        with unittest.mock.patch.object(
            auth_routes.settings, "GOOGLE_CLIENT_ID", "test-client-id"
        ), unittest.mock.patch(
            "app.routes.auth.id_token.verify_oauth2_token",
        ) as verify_token:
            verify_token.return_value = {
                "email": google_email,
                "email_verified": True,
                "name": "Cuenta Google",
                "given_name": "Cuenta",
            }
            login = client.post("/api/auth/google", json={
                "credential": "falso-id-token-de-prueba",
            })
        self.assertEqual(login.status_code, 200, login.text)
        token = login.json()["access_token"]
        self.assertIsNotNone(token)

        payload = {
            "category": "Reportar un problema",
            "message": "El grafico no carga despues de reiniciar la app.",
            "contact_email": None,
        }
        response = client.post(
            "/api/feedback/",
            json=payload,
            headers={"Authorization": f"Bearer {token}"},
        )
        self.assertEqual(response.status_code, 201, response.text)

    def test_feedback_validation_errors_are_explicit(self):
        """Los 422 del backend deben ser legibles por la UI (sin datos)."""
        client = self._make_http_client()
        register = client.post("/api/auth/register", json={
            "email": f"flow-{uuid4().hex[:10]}@example.com",
            "username": f"flow_{uuid4().hex[:10]}",
            "password": "secret-password-123",
            "password_confirm": "secret-password-123",
        })
        self.assertEqual(register.status_code, 200, register.text)
        login = client.post("/api/auth/login", json={
            "email": register.json()["email"],
            "password": "secret-password-123",
        })
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        too_short = client.post(
            "/api/feedback/",
            json={"category": "Sugerencia de mejora", "message": "corto", "contact_email": None},
            headers=headers,
        )
        self.assertEqual(too_short.status_code, 422)

        bad_category = client.post(
            "/api/feedback/",
            json={"category": "Otra cosa", "message": "texto largo suficiente aqui.", "contact_email": None},
            headers=headers,
        )
        self.assertEqual(bad_category.status_code, 422)

    def test_admin_feedback_and_survey_routers_require_admin_dependency(self):
        for router in (feedback_routes.admin_router, pulse_survey_routes.admin_router):
            self.assertTrue(
                any(
                    dependency.dependency is auth.require_admin
                    for dependency in router.dependencies
                )
            )


if __name__ == "__main__":
    unittest.main()
